check:
    bun run .github/check.ts

test:
    blood test --release

lint:
    blood lint

build:
    blood build app --release
