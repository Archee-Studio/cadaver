check:
    bun run .github/check.ts

progress word='':
    @bun run .github/progress.ts {{quote(word)}}

test:
    blood test --release

lint:
    blood lint

build:
    blood build app --release

install-blood:
    test -n "$RUNNER_TEMP" && test -n "$GITHUB_PATH"
    curl -fsSL --retry 3 -o "$RUNNER_TEMP/blood.tar.gz" https://github.com/anomalyco/blood/releases/download/v0.0.24/blood-0.0.24-linux-x86_64.tar.gz
    printf '%s  %s\n' e17a873659d8efbc8b772a50fdfda5d4caa34918f03d69b7bbc519028aceda94 "$RUNNER_TEMP/blood.tar.gz" | sha256sum -c -
    mkdir -p "$RUNNER_TEMP/blood"
    tar -xzf "$RUNNER_TEMP/blood.tar.gz" -C "$RUNNER_TEMP/blood"
    "$RUNNER_TEMP/blood/blood" pkg fetch
    echo "$RUNNER_TEMP/blood" >> "$GITHUB_PATH"

version value:
    bun run .github/version.ts {{quote(value)}}
