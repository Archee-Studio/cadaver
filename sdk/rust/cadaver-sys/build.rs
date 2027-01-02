use std::env;
use std::path::{Path, PathBuf};
use std::process::Command;

const RT_PREFIX: &str = "cadaver_rt";
const BLOOD_RELEASE: &str = "v0.0.30";

fn find_blood() -> Option<PathBuf> {
    if let Ok(explicit) = env::var("BLOOD_BIN") {
        let p = PathBuf::from(explicit);
        if p.is_file() {
            return Some(p);
        }
    }
    if let Ok(home) = env::var("HOME") {
        let candidate = Path::new(&home)
            .join(".blood")
            .join("toolchains")
            .join(BLOOD_RELEASE)
            .join(if cfg!(windows) { "blood.exe" } else { "blood" });
        if candidate.is_file() {
            return Some(candidate);
        }
    }
    let name = if cfg!(windows) { "blood.exe" } else { "blood" };
    if let Ok(path_var) = env::var("PATH") {
        for dir in env::split_paths(&path_var) {
            let candidate = dir.join(name);
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }
    None
}

fn emit_link_directives(lib_dir: &Path) {
    println!("cargo:rustc-link-search=native={}", lib_dir.display());
    println!("cargo:rustc-link-lib=static=cadaver");

    let target_os = env::var("CARGO_CFG_TARGET_OS").unwrap_or_default();
    match target_os.as_str() {
        "linux" => {
            println!("cargo:rustc-link-lib=m");
            println!("cargo:rustc-link-lib=pthread");
            println!("cargo:rustc-link-lib=dl");
        }
        "macos" => {
            println!("cargo:rustc-link-lib=framework=Metal");
            println!("cargo:rustc-link-lib=framework=Foundation");
            println!("cargo:rustc-link-lib=objc");
            println!("cargo:rustc-link-lib=m");
            println!("cargo:rustc-link-lib=pthread");
        }
        "windows" => {
            println!("cargo:rustc-link-lib=ws2_32");
            println!("cargo:rustc-link-lib=userenv");
            println!("cargo:rustc-link-lib=ntdll");
        }
        _ => {}
    }
}

fn copy(from: &Path, to: &Path) -> std::io::Result<()> {
    std::fs::create_dir_all(to)?;
    for entry in std::fs::read_dir(from)? {
        let entry = entry?;
        let target = to.join(entry.file_name());
        if entry.file_type()?.is_dir() {
            copy(&entry.path(), &target)?;
        } else {
            std::fs::copy(entry.path(), target)?;
        }
    }
    Ok(())
}

fn main() {
    if env::var_os("DOCS_RS").is_some() {
        return;
    }
    println!("cargo:rerun-if-env-changed=CADAVER_LIB_DIR");
    println!("cargo:rerun-if-env-changed=BLOOD_BIN");

    let manifest_dir = PathBuf::from(env::var("CARGO_MANIFEST_DIR").unwrap());
    let checkout = manifest_dir
        .join("..")
        .join("..")
        .join("..")
        .canonicalize()
        .unwrap_or_else(|_| manifest_dir.join("..").join("..").join(".."));

    if let Ok(explicit_dir) = env::var("CADAVER_LIB_DIR") {
        let dir = PathBuf::from(&explicit_dir);
        let archive = dir.join(if cfg!(windows) {
            "cadaver.lib"
        } else {
            "libcadaver.a"
        });
        if archive.is_file() {
            println!("cargo:rerun-if-changed={}", archive.display());
            emit_link_directives(&dir);
            return;
        }
        panic!(
            "CADAVER_LIB_DIR is set to {}, but {} was not found",
            dir.display(),
            archive.display()
        );
    }

    let out_dir = PathBuf::from(env::var("OUT_DIR").unwrap());
    let sources = manifest_dir.join("blood");
    let repo_root = if sources.is_dir() {
        println!("cargo:rerun-if-changed=blood");
        let root = out_dir.join("blood");
        copy(&sources, &root).expect("cannot unpack Cadaver sources");
        root
    } else {
        for input in ["pkg", "workspace.blood", "package.lock"] {
            println!("cargo:rerun-if-changed={}", checkout.join(input).display());
        }
        checkout
    };
    let lib_path = out_dir.join(if cfg!(windows) {
        "cadaver.lib"
    } else {
        "libcadaver.a"
    });
    let header_path = out_dir.join("cadaver.h");

    let blood = find_blood().unwrap_or_else(|| {
        panic!(
            "Could not find Blood toolchain ({BLOOD_RELEASE}). Install Blood or set CADAVER_LIB_DIR / BLOOD_BIN."
        )
    });

    if sources.is_dir() {
        let fetched = Command::new(&blood).current_dir(&repo_root)
            .args(["pkg", "fetch"]).status().expect("cannot fetch Blood dependencies");
        assert!(fetched.success(), "blood pkg fetch failed");
    }

    let status = Command::new(&blood)
        .current_dir(&repo_root)
        .args([
            "build",
            "pkg/ffi",
            "--release",
            "--emit",
            "staticlib",
            "--rt-prefix",
            RT_PREFIX,
            "--emit-header",
        ])
        .arg(&header_path)
        .arg("-o")
        .arg(&lib_path)
        .status()
        .unwrap_or_else(|e| panic!("failed to run {}: {e}", blood.display()));

    if !status.success() {
        panic!(
            "blood build pkg/ffi --emit staticlib failed with status {status}"
        );
    }

    emit_link_directives(&out_dir);
}
