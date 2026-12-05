# World at War

- **Names**: domain words come from `GLOSSARY.md`; its _Avoid_ words stay out of code, docs and commit messages.
- **Formats** of content (wars, borders, translations): `CONTENT_GUIDE.md`. **Tools**: the table in `README.md`.
- **Altered content**: point the build and tools at a copy with `WAW_CONTENT=<dir>`.
- **Behaviour unchanged?** `node tools/compare.mjs [ref]` diffs `dist/` and the rendered DOM of a few routes against a git ref; trust it over screenshots.
- **Review**: `CODING_STANDARDS.md`.
