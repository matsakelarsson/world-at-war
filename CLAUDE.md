# World at War

- **Names**: domain words come from `GLOSSARY.md`; its _Avoid_ words stay out of code, docs and commit messages.
- **Formats** of content (wars, borders, translations): `CONTENT_GUIDE.md`. **Tools**: the table in `README.md`.
- **Altered content**: point the build and tools at a copy with `WAW_CONTENT=<dir>`.
- **Behaviour unchanged?** `node tools/compare.mjs [ref] [routes…]` diffs `dist/`, and each route's DOM and map canvases once settled, against a git ref; both are exact, where screenshots are noisy.
- **Review**: before committing, have the `reviewer` agent review the change; its rules are in `CODING_STANDARDS.md`.
