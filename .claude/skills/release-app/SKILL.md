---
name: release-app
description: Get a finished change onto the owner's phone safely. Use when asked to release, publish, deploy, merge or push the app live, or before pushing app files to the default branch.
---

# Release the app

The default branch, `claude/project-thread-guntfr`, is what GitHub Pages serves. Pushing there is the release, so do it only when the owner asked for it. Otherwise open a pull request.

1. If the change came from OpenSpec, archive it so the specs match the app.
2. Raise `CACHE` in `sw.js` by one, once per release.
3. If stored data changed shape, test opening data from the previous version and restoring an old backup.
4. Update `README.md` if a feature was added or changed.
5. Run `npm run verify`. All of it must pass.
6. Push, then tell the owner in plain words what is new and how to get it: open the app and tap Reload on "A new version is ready", or close it fully and open it again. If the icon or manifest changed, Android can take about a day to show it.
7. If something is broken on the phone, revert the commit and raise `CACHE` again. The phone needs a higher version to pick up the fix. Never ask the owner to clear site data or uninstall: that deletes their entries.
