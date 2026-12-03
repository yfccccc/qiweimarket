// Stateful subset of the Prisma checkpoint contract used by the real lease service.
// In-memory atomic operations only: this is not PostgreSQL concurrency evidence.
const copy = value => structuredClone(value);
function matches(row, where = {}) {
  return Object.entries(where).every(([key, value]) => {
    if (value === undefined) return true;
    if (key === 'OR') return value.some(part => matches(row, part));
    if (key === 'AND') return [].concat(value).every(part => matches(row, part));
    if (key === 'NOT') return [].concat(value).every(part => !matches(row, part));
    const actual = row[key];
    if (value instanceof Date) return actual instanceof Date && actual.getTime() === value.getTime();
    if (value && typeof value === 'object') {
      return Object.entries(value).every(([operator, wanted]) => {
        switch (operator) {
          case 'equals': return matches({ value: actual }, { value: wanted });
          case 'not': return !matches({ value: actual }, { value: wanted });
          case 'lt': return actual != null && actual < wanted;
          case 'lte': return actual != null && actual <= wanted;
          case 'gt': return actual != null && actual > wanted;
          case 'gte': return actual != null && actual >= wanted;
          case 'in': return wanted.includes(actual);
          default: throw new Error(`Unsupported fixture predicate: ${key}.${operator}`);
        }
      });
    }
    return actual === value;
  });
}
function createCheckpointStore() {
  const rows = new Map();
  const uniqueError = () => Object.assign(new Error('Unique constraint failed: WecomReadCheckpoint.id'), { code: 'P2002' });
  function apply(row, data) {
    const next = copy(row);
    for (const [key, value] of Object.entries(data)) {
      if (value === undefined) continue;
      next[key] = value && typeof value === 'object' && 'increment' in value
        ? next[key] + value.increment : copy(value);
    }
    if (Object.keys(data).length) next.updatedAt = new Date();
    return next;
  }
  function project(row, select) {
    if (!row) return null;
    return copy(select ? Object.fromEntries(Object.keys(select).filter(key => select[key]).map(key => [key, row[key]])) : row);
  }
  const model = {
    async createMany({ data, skipDuplicates = false }) {
      const pending = new Map();
      for (const create of [].concat(data)) {
        for (const field of ['id', 'enterpriseId', 'corpId']) {
          if (typeof create[field] !== 'string') throw new Error('Missing required checkpoint field: ' + field);
        }
        if (rows.has(create.id) || pending.has(create.id)) {
          if (skipDuplicates) continue;
          throw uniqueError();
        }
        pending.set(create.id, { conversationScope: '', notificationId: null, status: 'pending', revision: '',
          payloadJson: '{}', nextAttemptAt: new Date(), leaseUntil: null, leaseToken: null,
          attempts: 0, errorCode: null, updatedAt: new Date(), ...copy(create) });
      }
      for (const [id, row] of pending) rows.set(id, row);
      return { count: pending.size };
    },
    async findUniqueOrThrow(args) {
      const row = await model.findUnique(args);
      if (!row) throw Object.assign(new Error('Checkpoint not found'), { code: 'P2025' });
      return row;
    },
    async upsert({ where, create, update }) {
      if (typeof where.id !== 'string') throw new Error('Checkpoint upsert requires its unique id');
      const existing = rows.get(where.id);
      if (existing && matches(existing, where)) {
        const next = apply(existing, update);
        if (next.id !== existing.id && rows.has(next.id)) throw uniqueError();
        rows.delete(existing.id); rows.set(next.id, next);
        return copy(next);
      }
      if (rows.has(create.id)) throw uniqueError();
      for (const field of ['id', 'enterpriseId', 'corpId']) {
        if (typeof create[field] !== 'string') throw new Error(`Missing required checkpoint field: ${field}`);
      }
      const next = { conversationScope: '', notificationId: null, status: 'pending', revision: '',
        payloadJson: '{}', nextAttemptAt: new Date(), leaseUntil: null, leaseToken: null,
        attempts: 0, errorCode: null, updatedAt: new Date(), ...copy(create) };
      rows.set(next.id, next);
      return copy(next);
    },
    async updateMany({ where, data }) {
      const selected = [...rows.values()].filter(row => matches(row, where));
      const updated = selected.map(row => apply(row, data));
      const untouched = new Set([...rows.keys()].filter(id => !selected.some(row => row.id === id)));
      for (const row of updated) { if (untouched.has(row.id)) throw uniqueError(); untouched.add(row.id); }
      selected.forEach(row => rows.delete(row.id)); updated.forEach(row => rows.set(row.id, row));
      return { count: updated.length };
    },
    async findUnique({ where, select }) {
      if (typeof where.id !== 'string') throw new Error('Checkpoint findUnique requires its unique id');
      const row = rows.get(where.id);
      return project(row && matches(row, where) ? row : null, select);
    },
    async findFirst({ where, select }) { return project([...rows.values()].find(row => matches(row, where)), select); }
  };
  return { model, reset: () => rows.clear(), snapshot: () => copy([...rows.values()]),
    matchesNotification(row, where) {
      const { checkpoints, ...scalar } = where;
      return matches(row, scalar) && (!checkpoints || ![...rows.values()].some(receipt =>
        receipt.notificationId === row.id && matches(receipt, checkpoints.none)));
    }
  };
}
module.exports = { createCheckpointStore, matches };
