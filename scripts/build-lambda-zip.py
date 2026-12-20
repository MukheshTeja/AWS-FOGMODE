"""Write a Lambda ZIP with portable entry names from an installed package directory."""

import argparse
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("package", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    package = args.package.resolve()
    if not (package / "rail_relay/main.py").is_file():
        parser.error("package is missing rail_relay/main.py")
    cores = list((package / "pydantic_core").glob("_pydantic_core.*.so"))
    if not cores or "x86_64-linux" not in cores[0].name:
        parser.error("package is missing the Linux x86-64 pydantic-core wheel")

    with ZipFile(args.output, "w", ZIP_DEFLATED) as archive:
        for file in sorted(package.rglob("*")):
            relative = file.relative_to(package)
            if file.is_file() and "__pycache__" not in relative.parts:
                archive.write(file, relative.as_posix())


if __name__ == "__main__":
    main()
