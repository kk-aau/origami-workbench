// SPDX-License-Identifier: GPL-2.0-only
// wasm export of the same ReferenceFinder adapter as src-tauri/reference-finder/main.cpp:
// one query (width,height,rank,nx,ny,distance,count,error) → JSON string.
// Compiled with Emscripten; the C++ core is the unchanged upstream ReferenceFinder core.
#include "ReferenceFinder.h"
#include "class/refLine/refLine.h"
#include "class/refMark/refMark.h"
#include "math/paper.h"
#include <iomanip>
#include <sstream>
#include <string>
#include <cmath>
#include <emscripten/emscripten.h>

static double previousWidth = 0, previousHeight = 0;
static int previousRank = 0;

extern "C" EMSCRIPTEN_KEEPALIVE
const char* zhezhi_rf_query(double width, double height, int rank, double nx, double ny,
                            double distance, int count, double error) {
  static std::string output;
  if (!std::isfinite(width) || !std::isfinite(height) || width <= 0 || height <= 0 ||
      rank < 1 || rank > 6 || count < 1 || count > 10 || !std::isfinite(nx) ||
      !std::isfinite(ny) || !std::isfinite(distance) || !std::isfinite(error) ||
      std::abs(std::hypot(nx, ny) - 1) > 1e-8) {
    output = "{\"error\":\"invalid geometry\"}";
    return output.c_str();
  }
  try {
    if (width != previousWidth || height != previousHeight || rank != previousRank) {
      Shared::sPaper = Paper(width, height);
      Shared::sMaxRank = rank;
      Shared::useDatabase = false;
      Shared::existingMarks.clear();
      Shared::existingLines.clear();
      for (int i = 0; i < 7; ++i) Shared::sAxiomWeights[Shared::sAxioms[i] - 1] = 1 << i;
      ReferenceFinder::BuildAndExportDatabase();
      previousWidth = width;
      previousHeight = height;
      previousRank = rank;
    }
    Shared::sGoodEnoughError = error;
    XYLine target(distance, XYPt(nx, ny));
    std::vector<RefLine*> lines;
    ReferenceFinder::FindBestLines(target, lines, static_cast<short>(count));
    std::ostringstream os;
    os << std::setprecision(17) << "{\"solutions\":[";
    bool first = true;
    for (auto* line : lines) {
      if (!first) os << ',';
      first = false;
      os << "{\"error\":" << line->DistanceTo(target) << ",\"line\":[" << line->l.u.x << ','
         << line->l.u.y << ',' << line->l.d << "],\"construction\":[";
      line->BuildAndNumberSequence();
      bool firstStep = true;
      for (auto* ref : RefBase::sSequence) {
        if (!ref->IsLine()) continue;
        auto* crease = static_cast<RefLine*>(ref);
        if (crease->IsOnEdge()) continue;
        if (!firstStep) os << ',';
        firstStep = false;
        os << '[' << crease->l.u.x << ',' << crease->l.u.y << ',' << crease->l.d << ']';
      }
      os << "]}";
    }
    os << "]}";
    output = os.str();
  } catch (...) {
    output = "{\"error\":\"reference search failed\"}";
  }
  return output.c_str();
}
