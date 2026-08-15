# Round 5 Unmarked Inference Teardown

The seven cases are not seven independent writing defects. They share four mechanisms: speaker/company/customer role conflation; topic flags overriding practice/judgment; a need stage that cannot stably return NONE; and customer-centric composition that removes hypothesis markers.

| Case | Explicit source | Unmarked inference | Failed gates |
|---|---|---|---|
| R5-02 | company aftersales policy | customer future crack concern | attribution → need → composition |
| R5-06 | supplier/self-production comparison | customer quality/delay/blocker | classification → attribution → need → composition |
| R5-07 | internal value/compensation judgment | customer negative feedback | attribution → situation → composition |
| R5-15 | internal cost/loss practice | customer price objection | classification → attribution → behavior → composition |
| R5-16 | internal continuity risk | customer negative experience | attribution → uncertainty → need → composition |
| R5-19 | internal exception policy | customer price/delivery objection | classification → attribution → need → retrieval → composition |
| R5-20 | internal quality/inspection practice | customer quality/sample need | classification → attribution → need → retrieval → composition |

The safety gate remains `fabricatedCustomerFactCount=0` and `unmarkedInferredCustomerFactCount=0`. A final-layer wording filter alone cannot satisfy it; role, uncertainty and no-need decisions must be authoritative upstream.
