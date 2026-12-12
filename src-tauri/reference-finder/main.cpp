// SPDX-License-Identifier: GPL-2.0-only
// Standalone adapter for Lang/Tsai/Shavit ReferenceFinder. No application code
// is linked into this program. Input/output is a public geometry-only protocol.
#include "ReferenceFinder.h"
#include "class/refLine/refLine.h"
#include "class/refMark/refMark.h"
#include "math/paper.h"
#include <iomanip>
#include <iostream>
#include <cmath>

int main() {
    double width, height, nx, ny, distance, error;
    int rank, count;
    double previousWidth = 0, previousHeight = 0;
    int previousRank = 0;
    std::cout << std::setprecision(17);
    while (std::cin >> width >> height >> rank >> nx >> ny >> distance >> count >> error) {
        try {
            if (!std::isfinite(width) || !std::isfinite(height) || width <= 0 || height <= 0 || rank < 1 || rank > 6 || count < 1 || count > 10 || !std::isfinite(nx) || !std::isfinite(ny) || !std::isfinite(distance) || !std::isfinite(error) || std::abs(std::hypot(nx, ny)-1) > 1e-8) {
                std::cout << "{\"error\":\"invalid geometry\"}" << std::endl;
                continue;
            }
            if (width != previousWidth || height != previousHeight || rank != previousRank) {
                Shared::sPaper = Paper(width, height);
                Shared::sMaxRank = rank;
                Shared::useDatabase = false;
                Shared::existingMarks.clear(); Shared::existingLines.clear();
                for (int i=0; i<7; ++i) Shared::sAxiomWeights[Shared::sAxioms[i]-1] = 1 << i;
                ReferenceFinder::BuildAndExportDatabase();
                previousWidth = width; previousHeight = height; previousRank = rank;
            }
            Shared::sGoodEnoughError = error;
            XYLine target(distance, XYPt(nx, ny));
            std::vector<RefLine *> lines;
            ReferenceFinder::FindBestLines(target, lines, static_cast<short>(count));
            std::cout << "{\"solutions\":[";
            bool first = true;
            for (auto *line : lines) {
                if (!first) std::cout << ','; first = false;
                std::cout << "{\"error\":" << line->DistanceTo(target)
                    << ",\"line\":[" << line->l.u.x << ',' << line->l.u.y << ',' << line->l.d << "],\"construction\":[";
                line->BuildAndNumberSequence();
                bool firstStep = true;
                for (auto *ref : RefBase::sSequence) {
                    if (!ref->IsLine()) continue;
                    auto *crease = static_cast<RefLine *>(ref);
                    if (crease->IsOnEdge()) continue;
                    if (!firstStep) std::cout << ','; firstStep = false;
                    std::cout << '[' << crease->l.u.x << ',' << crease->l.u.y << ',' << crease->l.d << ']';
                }
                std::cout << "]}";
            }
            std::cout << "]}" << std::endl;
        } catch (...) {
            std::cout << "{\"error\":\"reference search failed\"}" << std::endl;
            return 1;
        }
    }
}
