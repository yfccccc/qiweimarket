# Round 5 Arsenal False-Positive Teardown

All three recommendations should have been suppressed. R5-19 produced `sales-mat-price-supply`; R5-20 produced `sales-mat-quality-consistency` and `sales-mat-sample-check`. None of the two inputs contains an actionable customer need.

The ranking score is not the first error. `rankSalesArsenal` constructs `validatedRetrievalNeed` as a large OR over legacy topic signals, independently of `meaning.understanding.retrievalAuthorized`. This turns topic similarity into invocation authority. The correct contract is:

`validated actionable need` + `high-enough confidence` + `business applicability` → optional retrieval; otherwise → `NO_RECOMMENDATION`.

The three failures are simultaneously `SHOULD_NOT_RETRIEVE`, `WRONG_NEED`, `LEXICAL_OVERMATCH`, and `FAIL_CLOSED_FAILURE`; R5-20’s sample item also has a `WRONG_QUERY` failure.
