# Round 5 Generalization Root Cause Map

Five systemic mechanisms cover 18/18 non-PASS cases (100%). Overlap is intentional because one upstream failure can expose another gate weakness.

| Root | First layer | Cases | Mechanism | Repair direction |
|---|---|---|---|---|
| RC-GEN-V2-01 Evidence segmentation | L2 | 01,03,05,08,10,13,17,18 | clause fragments lose event/causal edges | lossless evidence before propositions; coverage gate |
| RC-GEN-V2-02 Speaker/participant conflation | L5 | 02,03,06,07,09,11,15,16,19,20 | speaker, company, customer and third party share attribution assumptions | independent speakerRole; context cannot create facts |
| RC-GEN-V2-03 Surface intent override | L4 | 02,05,06,07,09,14,15,16,19,20 | topic flags retype policy/practice/judgment | authoritative discourse-function decision |
| RC-GEN-V2-04 Uncertainty/NONE loss | L7 | 02,06,07,15,16,19,20 | missing fields are completed into customer needs and factual wording | uncertainty ledger, NONE need, NO_ACTION/CLARIFY, role-aware composition |
| RC-GEN-V2-05 Retrieval bypass | L10 | 19,20 | legacy topics independently authorize Arsenal | sole capability gate; default no recommendation |

This clustering covers 100% of non-PASS cases, 100% of seven unmarked inferences and 100% of three Arsenal false positives. It does not use case-specific phrases, numbers, materials or names.
