# Coding standards

Rules for reviewing a change. The build and `npm test` enforce what a machine
can check (allowed values, CSS rules for every ink and style, preloads,
translations); these are the judgement calls they cannot make.

## Docs move with behaviour

A change to what the content may say, what a tool does or what the reader
sees updates `CONTENT_GUIDE.md`, `README.md` or `CONTRIBUTING.md` in the same
commit. A doc describing the old behaviour after the change is a defect.

## Glossary words

Names in code, comments, docs and commit messages use the terms in
`GLOSSARY.md`, and none of a term's _Avoid_ words in the sense the glossary
rules out. Context decides: "region" for a UN world region is fine, "region"
for an **Atom** is not. A new domain idea gets its term in `GLOSSARY.md` in
the same commit that names it.

## One source of truth

A fact the build, the tools and the site all need (a list of allowed values,
the border timeline, the map at a date, the locale checks) lives in one module
that the others import: `site/` for anything the site needs, `tools/` for the
build only. A second copy, even a short one, is a defect.

The battle sites load `shared/v1/` from the deployed site (README, Deploying);
the files there are copied from their single sources in `site/` by the build.
Keep their interface: a breaking change goes into `shared/v2/`.

## Behaviour-preserving changes say so

A refactor states in its commit message that `dist/data/` and the rendered
pages are unchanged (`node tools/compare.mjs`), or names each difference and
why it is wanted.

## Tests need no build

A new unit test goes in `tests/unit/`, runs on a small fixture, and reads
neither `dist/` nor the full content.
