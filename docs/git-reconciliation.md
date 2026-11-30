# Final 2D architecture commit preparation

Branch: `Roja-Shree`. The 46 exact paths proposed for the next commit are listed in [`proposed-commit-files.txt`](proposed-commit-files.txt). The list contains the current tracked changes and the new saved-design SVG preview stylesheet. Deleted paths record removal of obsolete inference application code.

The seven Docker and Compose files (`compose.yaml`, the backend and frontend `Dockerfile` and `.dockerignore` files, `luvenza-frontend/nginx.conf`, and `render.yaml`) remain outside this commit. The other untracked academic deployment files are also outside this proposal. Historical database records and local model artifacts are untouched.

Full offline regression suites passed: backend 172/172, frontend 10/10. The frontend production build passed. Rerun `git diff --check` and inspect the exact path list immediately before staging. The staging area is empty.

After visual approval, from the repository root:

```powershell
git add --pathspec-from-file=docs/proposed-commit-files.txt
git diff --cached --check
git diff --cached --stat
git commit -m "Restore 2D garment customization and remove obsolete inference and 3D code"
```

Inspect the staged summary before committing, and keep the excluded Docker and deployment paths untracked.
