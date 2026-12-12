// Complete types before ReferenceFinder's template static declarations. MSVC
// mangles an incomplete `class RefMark` differently from its `struct` definition.
#include "class/refMark/refMark.h"
#include "class/refLine/refLine.h"
