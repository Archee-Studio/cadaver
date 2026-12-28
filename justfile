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
    #!/usr/bin/env bash
    set -euo pipefail
    test -n "$RUNNER_TEMP" && test -n "$GITHUB_PATH"
    os=$(uname -s)
    arch=$(uname -m)
    case "$os-$arch" in
      Linux-x86_64)
        pkg="blood-0.0.25-linux-x86_64.tar.gz"
        sha="0c5e90877eda2a174500dbe02f37b35b0c5e771a7e60919b3eb42cb517fd7e84"
        ;;
      Linux-aarch64|Linux-arm64)
        pkg="blood-0.0.25-linux-arm64.tar.gz"
        sha="68a0dd09f4386ee8a39c4120857e015fc94afa1830ca98341bb7a0fb294b2249"
        ;;
      Darwin-arm64)
        pkg="blood-0.0.25-macos-arm64.tar.gz"
        sha="d480f13c805a11a829297fd5dcc9cb0cef71fbcbbacae87725dd3edaabdbe566"
        ;;
      *)
        echo "unsupported host: $os-$arch" >&2
        exit 1
        ;;
    esac
    curl -fsSL --retry 3 -o "$RUNNER_TEMP/blood.tar.gz" "https://github.com/anomalyco/blood/releases/download/v0.0.25/$pkg"
    if command -v sha256sum >/dev/null 2>&1; then
      printf '%s  %s\n' "$sha" "$RUNNER_TEMP/blood.tar.gz" | sha256sum -c -
    else
      printf '%s  %s\n' "$sha" "$RUNNER_TEMP/blood.tar.gz" | shasum -a 256 -c -
    fi
    mkdir -p "$RUNNER_TEMP/blood"
    tar -xzf "$RUNNER_TEMP/blood.tar.gz" -C "$RUNNER_TEMP/blood"
    "$RUNNER_TEMP/blood/blood" pkg fetch
    echo "$RUNNER_TEMP/blood" >> "$GITHUB_PATH"

version value:
    bun run .github/version.ts {{quote(value)}}
