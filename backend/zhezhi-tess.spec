from pathlib import Path

analysis = Analysis(
    ['tessellate.py'],
    pathex=[str(Path(SPECPATH).parent / 'vendor' / 'pleat')],
    excludes=['tkinter', 'IPython', 'numba', 'llvmlite', 'matplotlib', 'PIL', 'cv2'],
)
pyz = PYZ(analysis.pure)
exe = EXE(pyz, analysis.scripts, [], exclude_binaries=True, name='zhezhi-tess', console=True, upx=True)
bundle = COLLECT(exe, analysis.binaries, analysis.datas, name='zhezhi-tess', upx=True)
