FROM python:3.12-slim-bookworm

RUN python3 -m pip install --no-cache-dir pycryptodome==3.23.0 requests==2.32.5 \
    && mkdir -p /usr/local/marketclaw-datazone /mnt/data/marketclaw-events \
    && chmod 0700 /mnt/data/marketclaw-events

COPY vendor/wwspecapisdk.py312.so /usr/local/marketclaw-datazone/wwspecapisdk.so
COPY src/core.py src/program.py start.sh /usr/local/marketclaw-datazone/
COPY tests /tmp/marketclaw-datazone-tests

RUN chmod 0555 /usr/local/marketclaw-datazone/start.sh \
    && chmod 0444 /usr/local/marketclaw-datazone/core.py /usr/local/marketclaw-datazone/program.py /usr/local/marketclaw-datazone/wwspecapisdk.so \
    && python3 -m compileall -q /usr/local/marketclaw-datazone \
    && PYTHONPATH=/usr/local/marketclaw-datazone python3 -c "import wwspecapisdk; import program" \
    && PYTHONPATH=/usr/local/marketclaw-datazone python3 -m unittest discover -s /tmp/marketclaw-datazone-tests \
    && rm -rf /tmp/marketclaw-datazone-tests /usr/local/marketclaw-datazone/__pycache__

EXPOSE 8080
CMD ["/usr/local/marketclaw-datazone/start.sh"]
