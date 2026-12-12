import unittest
from xml.etree import ElementTree as ET

import cv2
import numpy as np

from photo_illustration import convert_photo
from photo_illustration.foreground import restore_neutral_panels
from photo_illustration.raster import render_layers


def subject(size=800, rim=False):
    """Synthetic paper faces on a contrasting background; no private photos."""
    photo = np.full((size * 4 // 5, size, 3), (105, 110, 105), np.uint8)

    def polygon(points, color):
        cv2.fillPoly(photo, [np.rint(np.array(points) * size).astype(np.int32)], color)

    if rim:
        photo[:] = (60, 100, 120)
        points = np.array([[.19, .225], [.775, .1625], [.875, .625], [.2375, .6875]])
        polygon(points, (99, 99, 99))
        polygon((points - points.mean(0)) * .87 + points.mean(0), (172, 172, 172))
    else:
        polygon([[.14,.45],[.26,.1],[.55,.25],[.81,.16],[.74,.73],[.44,.64]], (65,115,160))
        polygon([[.14,.45],[.26,.1],[.44,.64]], (42,85,140))
        polygon([[.55,.25],[.81,.16],[.74,.73]], (145,158,174))
    return cv2.imencode(".png", photo)[1].tobytes()


class TestPhotoIllustration(unittest.TestCase):
    def test_small_photo_chinese_name_and_editable_paths(self):
        svg = convert_photo(subject(200), "原图/折纸 鹤&纸.png")
        image = ET.fromstring(svg)
        self.assertEqual(image.attrib["viewBox"], "0 0 200 160")
        self.assertEqual(image.find("{*}title").text, "折纸 鹤&纸")
        self.assertIsNotNone(image.find(".//{*}clipPath"))
        self.assertGreater(len(image.findall(".//{*}path")), 3)
        self.assertIsNone(image.find(".//{*}image"))

    def test_resolution_palette_and_brightness_change_the_vector_result(self):
        photo = subject()

        def run(**params):
            return ET.fromstring(convert_photo(photo, "纸.png", paper_edges=False, **params))

        base = run(brightness=0)
        small = run(resolution=320)
        self.assertEqual(small.attrib["viewBox"], "0 0 320 256")
        self.assertEqual(small.attrib["width"], base.attrib["width"])
        paths = ".//{*}g[@id='paper-faces']/{*}path"
        palette = lambda image: {el.get("fill") for el in image.findall(paths)}
        self.assertGreater(len(palette(base)), len(palette(run(colors=2, brightness=0))))
        lighter = run(brightness=2)
        self.assertNotEqual(palette(lighter), palette(base))
        self.assertEqual([p.get("d") for p in lighter.findall(paths)],
                         [p.get("d") for p in base.findall(paths)])
        self.assertEqual(ET.tostring(run(brightness=0)), ET.tostring(base))

    def test_paper_edge_switch_controls_real_rim_polygons(self):
        photo = subject(rim=True)
        on = ET.fromstring(convert_photo(photo, "折纸.png"))
        off = ET.fromstring(convert_photo(photo, "折纸.png", paper_edges=False))
        rims = ".//{*}g[@id='tonal-rim-faces']/{*}path"
        self.assertGreater(len(on.findall(rims)), 0)
        self.assertEqual(off.findall(rims), [])

    def test_structure_mode_defaults_to_editable_faces_and_optional_fold_marks(self):
        photo = subject(200)
        svg = convert_photo(photo, "折纸.png")
        self.assertEqual(convert_photo(photo, "折纸.png", mode="structure"), svg)
        detail = ".//{*}g[@id='face-detail']/{*}path"
        folds = ".//{*}g[@id='structural-fold-lines']/{*}path"
        default = ET.fromstring(svg)
        off = ET.fromstring(convert_photo(photo, "折纸.png", paper_edges=False))
        classic = ET.fromstring(convert_photo(photo, "折纸.png", mode="classic"))
        self.assertTrue(default.findall(detail))
        self.assertTrue(default.findall(folds))
        self.assertTrue(off.findall(detail))
        self.assertFalse(off.findall(folds))
        self.assertFalse(classic.findall(detail))
        with self.assertRaisesRegex(ValueError, "模式"):
            convert_photo(photo, "折纸.png", mode="invalid")

    def test_raster_matches_evenodd_clip_group_opacity_and_transparent_background(self):
        svg = ('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="12" viewBox="0 0 24 12">'
               '<defs><clipPath id="body-mask"><path d="M2 2L22 2L22 10L2 10Z M15 4L19 4L19 8L15 8Z"/>'
               '</clipPath></defs><g clip-path="url(#body-mask)" opacity=".5">'
               '<path fill="#ff0000" d="M0 0L24 0L24 12L0 12Z"/>'
               '<path fill="#0000ff" d="M6 2L10 2L10 10L6 10Z"/>'
               '</g></svg>')
        image = render_layers(svg)
        self.assertEqual(tuple(image[500, 400]), (0, 0, 255, 128))
        self.assertEqual(tuple(image[500, 800]), (255, 0, 0, 128))
        self.assertEqual(image[500, 1700, 3], 0)
        self.assertEqual(image[0, 0, 3], 0)

    def test_structure_raster_gradient_translation_and_inherited_outline(self):
        svg = (
            '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20" viewBox="0 0 40 20">'
            '<defs><clipPath id="body-mask"><path d="M0 0L40 0L40 20L0 20Z"/></clipPath></defs>'
            '<defs><linearGradient id="paper" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="10" y2="0">'
            '<stop offset="0" stop-color="#ff0000"/><stop offset="1" stop-color="#ff0000" stop-opacity="0"/>'
            '</linearGradient></defs><g clip-path="url(#body-mask)" opacity="0.5">'
            '<path transform="translate(10 2)" fill="url(#paper)" d="M0 0L10 0L10 7L0 7Z"/>'
            '<g fill="none" stroke="#0000ff" stroke-width="4" stroke-linecap="round">'
            '<path transform="translate(3 4)" opacity=".5" d="M2 9L15 9L15 14"/></g></g></svg>'
        )
        image = render_layers(svg, export_width=40)
        self.assertEqual(tuple(image[4, 11, :3]), (0, 0, 255))
        self.assertGreater(image[4, 11, 3], 100)
        self.assertLess(image[4, 18, 3], 24)
        self.assertEqual(image[4, 3, 3], 0)
        self.assertEqual(tuple(image[13, 4]), (255, 0, 0, 64))  # Rounded line cap.
        self.assertEqual(image[16, 13, 3], 0)  # Open path with inherited fill="none".

    def test_unreadable_or_unsegmentable_image_reports_failure(self):
        with self.assertRaisesRegex(ValueError, "图片"):
            convert_photo(b"bad", "broken.png")
        with self.assertRaisesRegex(ValueError, "主体"):
            convert_photo(cv2.imencode(".png", np.zeros((150, 200, 3), np.uint8))[1].tobytes(), "灰.png")
        with self.assertRaisesRegex(ValueError, "太窄"):
            convert_photo(cv2.imencode(".png", np.zeros((1200, 1, 3), np.uint8))[1].tobytes(), "窄.png")

    def test_neutral_paper_joined_to_coloured_paper_on_a_shaded_neutral_background(self):
        # Keep the known coloured panel but omit the adjoining panel from the seed.
        # A separate sheet elsewhere has just as much contrast; it must stay out.
        for tone in (45, 224):
            photo = np.empty((360, 480, 3), np.uint8)
            photo[:] = np.linspace(115, 173, 360).astype(np.uint8)[:, None, None]
            seed = np.zeros(photo.shape[:2], np.uint8)
            cv2.fillConvexPoly(seed, np.array([[95,125],[208,70],[196,247],[78,206]]), 1)
            neutral = np.zeros_like(seed)
            cv2.fillConvexPoly(neutral, np.array([[208,70],[325,134],[333,225],[196,247]]), 1)
            photo[seed > 0] = (65, 135, 211)
            photo[neutral > 0] = (tone, tone, tone)
            cv2.rectangle(photo, (375, 18), (452, 70), (tone, tone, tone), cv2.FILLED)
            got = restore_neutral_panels(photo, cv2.cvtColor(photo, cv2.COLOR_BGR2LAB), seed > 0)
            self.assertGreater(got[neutral > 0].mean(), .97)
            self.assertTrue(got[seed > 0].all())
            self.assertFalse(got[30:60, 389:432].any())
            self.assertFalse(got[270:310, 145:300].any())

    def test_colored_subject_without_adjacent_neutral_panel_retains_original_mask(self):
        photo = np.full((300, 400, 3), 155, np.uint8)
        original = np.zeros(photo.shape[:2], np.uint8)
        cv2.circle(original, (165,170), 65, 1, cv2.FILLED)
        photo[original > 0] = (185,135,35)
        cv2.circle(photo, (315, 83), 34, (207,207,207), cv2.FILLED)
        result = restore_neutral_panels(photo, cv2.cvtColor(photo, cv2.COLOR_BGR2LAB), original > 0)
        np.testing.assert_array_equal(result, original > 0)


if __name__ == "__main__":
    unittest.main()
