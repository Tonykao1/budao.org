# MY GRASS CLOUD — Phase 1.5: Restore real original-voice archives

Date: 2026-12-02. **Preview-only engineering, not live customer cloud sync.**

## Implemented

- `my-grass-cloud-legacy-restore-v1.js` fetches the authenticated encrypted cloud index and folio records, verifies the resident identity and every deterministic record UUID, decrypts the original voice chunks on the device, and checks the original SHA-256, bytes and format against archive metadata.
- For completed reading journeys, the full verse timeline must pass the actual MyGrassCore `normalizeReadingJourney` validator; `audioId`, size, media type, Scripture reference and segment duration must agree. Older recordings without a verified timeline remain unbound; no synthetic verse boundaries are created.
- Before touching any local store, every required original master is recovered and authenticated. Wrong key, wrong owner, missing or tampered cloud entry, conflicting local state or incomplete audio leads to an error **without writing**.
- `my-grass-cloud-legacy-store-v1.js` upgrades the original audio database `budao.my-grass.v1.audio` from schema v1 to v2 while preserving all existing records, and writes **all verified originals and a recovery journal atomically in one IndexedDB transaction**.
- Original audio is added using **write-once `add()`**, not overwrite-capable `put()`. A collision or interrupted transaction aborts the entire audio batch.
- The durable owner-scoped `cloudRestoreJournal` stores the private text archive alongside committed originals. If the browser closes after the audio transaction but before the text archive completes, the same resident can verify the bytes again and finish the remaining text updates, without reuploading anything.
- The actual workstation Preview (`feat/my-grass-cuv-shen-bible-v1`) loads these modules, offers a manually clicked **云端恢复**, asks for the recovery phrase only after a successful server availability check, confirms the intended restore, blocks concurrent notebook edits, and re-emits the restored verse timeline for playback.

## Known limitations and release gates

1. The Preview backend remains **disabled** by default. No production/Preview migration, true R2 connection, genuine cross-border private voice transfer, or paid storage enrollment has been performed.
2. Automated end-to-end verification currently uses **synthetic encrypted data and mock IndexedDB / object storage**, not real Mac/iOS/Android hardware.
3. Legacy text uses parent-bridge/localStorage keys: the recovery journal supports replay after partial text writes but cannot guarantee a single atomic commit across IndexedDB and localStorage. UI blocks its own concurrent edits and checks fields before write; third-party tabs could still race. Browser locking and real-device tests are required before enabling for real users.
4. The cloud upload side must connect the real workstation and store every required text/audio object before remote recovery is usable. Current preparation is still local-only.
5. Regional compliance, legal operator, consent/retention policy, real object-store checksum/CORS behavior, storage quotas and global no-charge guardrails still require independent acceptance.

**Do not enable cloud production flags or merge divergent old workroom branches into main without separate compatibility/security validation.**
