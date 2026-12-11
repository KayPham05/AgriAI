# Postman Review and Verification Rules

These rules apply only to changes under `postman/`, including PR #102 and all later commits.

1. **Reproduce behavior bugs first.** Run the same test or probe before and after the fix. Record why it fails on the old revision and how it passes on the new revision.
2. **Verify the next step in every multi-step flow.** Assert the requests actually sent, the token and IDs used, and the state left behind. If a link-creation response returns the wrong plant-disease pair, the collection must fail and send zero repair or delete requests for the wrong ID.
3. **Persist state only after proof.** Save an ID, token, or completion marker only after its corresponding condition is verified. Dependent steps must skip writes when verified data is missing. On failure, retain enough state for retry or recovery.
4. **Test auth, teardown, and recovery transitions with an injected failure.** Prefer Newman against localhost. Use an isolated API/PostgreSQL environment when database state must be confirmed. For example, run Folder 10 until the user is locked, fail catalog teardown at the changed transition, run Folder 11, then prove the core flow reruns on the same environment.
5. **Regenerate and verify generated assets.** When changing a generator or source script, regenerate the JSON and check parity. Before handoff, run the validator, the complete Newman suite, and `git diff --check`. Report mock, real-API, and GitHub Actions evidence separately; record the SHA for each CI artifact or run and state what was not run.

Reviewers must distinguish automated CI evidence from manual review evidence. Do not fix unrelated collection business behavior in a rules or verification change.
