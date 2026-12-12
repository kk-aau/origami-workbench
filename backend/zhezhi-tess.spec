from pathlib import Path

analysis = Analysis(
    ['tessellate.py'],
    pathex=[str(Path(SPECPATH).parent / 'vendor' / 'pleat')],
    excludes=['tkinter', 'IPython', 'numba', 'llvmlite', 'matplotlib', 'PIL'],
)
# The Windows cv2 hook collects its optional video capture/encoding DLL.
# Photo decoding, segmentation and contour extraction use the core cv2 extension.
analysis.binaries = [
    entry for entry in analysis.binaries
    if not Path(entry[0]).match('opencv_videoio_ffmpeg*.dll')
]
pyz = PYZ(analysis.pure)
exe = EXE(pyz, analysis.scripts, [], exclude_binaries=True, name='zhezhi-tess', console=True, upx=True)
bundle = COLLECT(exe, analysis.binaries, analysis.datas, name='zhezhi-tess', upx=True)
