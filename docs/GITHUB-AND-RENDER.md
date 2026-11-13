# Source publishing and Render releases

Repository: https://github.com/akshattikaria/Volt_Nest_Ev . The original MVP source is on main, and was deployed as the fictional Render demo at https://voltnest-demo.onrender.com on 19 October 2026. Its verified initial release commit is e7965a2d520560242a5b18ef303f44f74ce8e28b.

v2 is a coding-only prelaunch upgrade. Publish it on a normal descendant branch and PR; preserve main and existing history. No force-push, unrelated file deletion, credential commit or production deployment is part of this coding release.

**Render Blueprint Auto Sync is separate from service automatic deploys.** A render.yaml change merged to the Blueprint's main branch may update environment variables and deploy even if autoDeployTrigger is off. Keep v2 on its release branch until deliberately replacing the demo.

After a reviewed release is ready: inspect the GitHub commit/tree, review the Blueprint changes for Free resources only, merge/apply deliberately, wait until live, then verify the actual returned HTTPS origin. The v2 configuration starts in preview mode with ads off. Configure real Supabase prelaunch later using V2-SETUP.md. No new public URL or account connection is needed for this coding phase.

For subsequent releases: branch from current remote main, run tests, publish a descendant commit, review, and only then deploy. Never count an unreferenced uploaded tree or an unverified ref update as a successful push. No user's laptop needs to run the server; account connections and opening a hosted URL happen in the browser when activated.
