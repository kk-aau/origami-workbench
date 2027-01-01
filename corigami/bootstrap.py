# Copyright 2026 Google LLC
# Licensed under the Apache License, Version 2.0. See LICENSE.txt.
# Adapted from docs/editor/js/py_worker.js at google-deepmind/origami-design
# 6d59e2a1bed6c292202bfd3e5a32b404f6d77d9d. Offline shims only.
import base64
import collections
from collections.abc import Iterable, Iterator, Mapping
import copy
import io
import json
import logging as _std_logging
import math
import re
import sys
import time
import types
import urllib.parse
import xml.etree.ElementTree as _StdET
import zipfile

# Lightweight pure-Python shims for tiny utility packages so bp_pipeline works
# with zero PyPI network calls (100% offline/airgapped once Pyodide loads).
if 'immutabledict' not in sys.modules:
  _immut_mod = types.ModuleType('immutabledict')
  class immutabledict(Mapping):
    def __init__(self, *args, **kwargs):
      self._d = dict(*args, **kwargs)
      self._hash = None
    def __getitem__(self, k):
      return self._d[k]
    def __iter__(self):
      return iter(self._d)
    def __len__(self):
      return len(self._d)
    def __repr__(self):
      return f'immutabledict({self._d!r})'
    def __hash__(self):
      if self._hash is None:
        self._hash = hash(frozenset(self._d.items()))
      return self._hash
    def __eq__(self, other):
      if isinstance(other, Mapping):
        return dict(self._d) == dict(other)
      return NotImplemented
    def __or__(self, other):
      if isinstance(other, Mapping):
        merged = dict(self._d)
        merged.update(other)
        return immutabledict(merged)
      return NotImplemented
    def copy(self):
      return immutabledict(self._d)
  _immut_mod.immutabledict = immutabledict
  sys.modules['immutabledict'] = _immut_mod

if 'more_itertools' not in sys.modules:
  _mi_mod = types.ModuleType('more_itertools')
  def all_unique(iterable, key=None):
    seen = set()
    seen_list = []
    for item in iterable:
      val = item if key is None else key(item)
      try:
        if val in seen:
          return False
        seen.add(val)
      except TypeError:
        if val in seen_list:
          return False
        seen_list.append(val)
    return True
  _mi_mod.all_unique = all_unique
  sys.modules['more_itertools'] = _mi_mod

if 'absl' not in sys.modules:
  _absl_mod = types.ModuleType('absl')
  _absl_log = types.ModuleType('absl.logging')
  _logger = _std_logging.getLogger('bp_pipeline')
  _absl_log.debug = _logger.debug
  _absl_log.info = _logger.info
  _absl_log.warning = _logger.warning
  _absl_log.warn = _logger.warning
  _absl_log.error = _logger.error
  _absl_log.exception = _logger.exception
  _absl_log.fatal = _logger.critical
  _absl_log.vlog = lambda level, msg, *a, **kw: None
  _absl_log.level_debug = lambda: False
  _absl_log.INFO = _std_logging.INFO
  _absl_log.WARNING = _std_logging.WARNING
  _absl_log.ERROR = _std_logging.ERROR
  _absl_log.DEBUG = _std_logging.DEBUG
  _absl_mod.logging = _absl_log
  sys.modules['absl'] = _absl_mod
  sys.modules['absl.logging'] = _absl_log
