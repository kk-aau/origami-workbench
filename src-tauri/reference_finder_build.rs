use std::{path::{Path,PathBuf},process::Command};

pub fn build() {
    fn absolute(path:&str)->PathBuf{PathBuf::from(Path::new(path).canonicalize().unwrap().to_string_lossy().trim_start_matches("\\\\?\\"))}
    let root=absolute("../vendor/precrease/ori-studio/third_party/reference-finder/src/core");
    println!("cargo:rerun-if-changed={}",root.display());
    println!("cargo:rerun-if-changed=reference-finder/main.cpp");
    println!("cargo:rerun-if-changed=reference-finder/native_types.h");
    println!("cargo:rerun-if-changed=reference_finder_build.rs");
    fn sources(dir:&Path,out:&mut Vec<PathBuf>){for e in std::fs::read_dir(dir).unwrap(){let p=e.unwrap().path();if p.is_dir(){sources(&p,out)}else if p.extension().is_some_and(|s|s=="cpp")&&p.file_name().unwrap()!="main.cpp"{out.push(p);}}}
    let mut files=Vec::new();sources(&root,&mut files);files.sort();
    let out=PathBuf::from(std::env::var_os("OUT_DIR").unwrap());
    let mut build=cc::Build::new();
    build.cpp(true).std("c++20").opt_level(2).debug(false).static_crt(true).warnings(false).cargo_metadata(false).define("_USE_MATH_DEFINES",None).define("_CRT_SECURE_NO_WARNINGS",None).include(&root).files(files);
    let compiler=build.get_compiler();
    let types=absolute("reference-finder/native_types.h");
    if compiler.is_like_msvc(){build.flag("/EHsc").flag(format!("/FI{}",types.display()));}
    else{build.flag("-include").flag(&types);}
    build.compile("reference_finder_core");
    let binary=out.join(if cfg!(windows){"zhezhi-reference-finder.exe"}else{"zhezhi-reference-finder"});
    let main=absolute("reference-finder/main.cpp");
    let mut command:Command=compiler.to_command();command.current_dir(&out);
    if compiler.is_like_msvc(){command.args(["/nologo","/EHsc","/std:c++20","/O2","/D_USE_MATH_DEFINES"]).arg(format!("/FI{}",types.display())).arg(format!("/I{}",root.display())).arg(main).arg(out.join("reference_finder_core.lib")).arg(format!("/Fe:{}",binary.display()));}
    else{command.args(["-std=c++20","-O2","-D_USE_MATH_DEFINES","-I"]).arg(&root).arg(main).arg(out.join("libreference_finder_core.a")).arg("-o").arg(&binary);}
    let result=command.output().expect("cannot launch ReferenceFinder compiler");
    assert!(result.status.success(),"ReferenceFinder build failed: {}\n{}",String::from_utf8_lossy(&result.stdout),String::from_utf8_lossy(&result.stderr));
    println!("cargo:rustc-env=ZHEZHI_REFERENCE_FINDER_BINARY={}",binary.display());
}
