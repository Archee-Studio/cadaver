set -euo pipefail
dest="$1"
lib="$2"
python -m pip install 'maturin>=1.7,<2' 'twine>=6,<7'
cp LICENSE THIRD_PARTY_NOTICES.md sdk/python/
trap 'rm -f sdk/python/LICENSE sdk/python/THIRD_PARTY_NOTICES.md' EXIT
flags=(--release)
if [[ "$(uname)" == Linux ]]; then flags+=(--compatibility manylinux_2_35); fi
CADAVER_LIB_DIR="$lib" maturin build --manifest-path sdk/python/Cargo.toml --interpreter "$(command -v python)" --out "$dest" "${flags[@]}"
python -m twine check --strict "$dest"/*.whl
python -m venv "$RUNNER_TEMP/wheel"
py="$RUNNER_TEMP/wheel/bin/python"
"$py" -m pip install pytest "$dest"/*.whl
"$py" -m pytest -q sdk/python/tests
