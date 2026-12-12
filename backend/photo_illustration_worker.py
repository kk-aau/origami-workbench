"""Fixed one-shot desktop protocol: UTF-8 options line followed by image bytes."""
import contextlib
import json
import sys
from xml.etree import ElementTree


def run():
    try:
        from photo_illustration import convert_photo
        header = json.loads(sys.stdin.buffer.readline().decode('utf-8'))
        with contextlib.redirect_stdout(sys.stderr):
            svg = convert_photo(sys.stdin.buffer.read(), header['name'],
                                resolution=header['resolution'], colors=header['colors'],
                                brightness=header['brightness'], paper_edges=header['paperEdges'],
                                mode=header.get('mode', 'structure'))
        root = ElementTree.fromstring(svg)
        group = root.find('.//*[@id="detected-paper-edges"]')
        result = {'svg': svg, 'width': int(root.attrib['width']), 'height': int(root.attrib['height']),
                  'addedStrokes': len(group) if group is not None else 0}
    except ImportError as error:
        print(f'照片计算组件未就绪：{error}', file=sys.stderr)
        return 1
    except (ValueError, KeyError) as error:
        print(str(error), file=sys.stderr)
        return 1
    except Exception as error:
        print(f'照片转换未完成（{type(error).__name__}）。', file=sys.stderr)
        return 1
    print(json.dumps(result, ensure_ascii=False, separators=(',', ':'), allow_nan=False))
    return 0
