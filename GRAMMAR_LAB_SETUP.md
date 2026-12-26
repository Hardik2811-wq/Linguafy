# Grammar Lab R30 local setup

Private draft only. Use Node 26 and synthetic accounts. The database, seed SQL, learner records and generated catalog are excluded from Git.

1. Obtain the authorized handover privately. Extract it under Linguafy_R30_Handover at the repository root. The allocation directory should contain Linguafy_R30_trial.sqlite and sql/001.sql through sql/004.sql.
2. Run npm ci and npm ci --prefix backend.
3. Run node scripts/prepare-r30.mjs to create the local topic navigation module. This preserves existing custom legacy mappings. New installations use the R30 catalog without legacy mappings.
4. Leave hosted database and Supabase configuration unset. Run npm run dev in the root and npm --prefix backend run dev in another terminal. Visit http://localhost:5173.
5. Run npm run typecheck, npm run build, npm run test:formats and npm run test:r30. For the optional Edge test, install Playwright with npm install --prefix .r29-tools playwright and run node scripts/r29-browser.mjs.

The first authenticated Lab call initializes local PGlite. The existing .local-r29 storage path and r29 module names preserve compatibility. Back up local progress before upgrading. Only known R29 membership is automatically migrated locally. Hosted databases are never initialized by the app. Never replay the full handover SQL over an existing database.

The 36-question grammar pilot remains separate from general English placement. No production deployment or independent linguistic approval is implied.
