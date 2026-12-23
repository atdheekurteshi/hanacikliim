"""Static integration assertions only; NOT Kotlin/Compose/Room/device execution."""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]/'app/src/main/java/com/example'
class LoaderOwnershipSource(unittest.TestCase):
 def setUp(self):self.ui=(ROOT/'MainActivity.kt').read_text().split('fun LoadSymptomLogDialog(',1)[1].split('@OptIn(ExperimentalLayoutApi::class)',1)[0]
 def test_loader_lifetime_revoked_before_parent_and_on_dispose(self):
  self.assertIn('var loaderOpen by remember(logDate, viewModel)',self.ui)
  self.assertIn('onDispose { loaderOpen = false }',self.ui)
  self.assertIn('if (loaderOpen) { loaderOpen = false; onDismiss() }',self.ui)
  self.assertIn('if (loaderOpen && loaded)',self.ui)
 def test_late_load_result_and_error_require_current_attempt_and_open_loader(self):
  self.assertIn('val attempt = retry',self.ui)
  self.assertIn('val savedBaseline = viewModel.loadDayForEdit(logDate)',self.ui)
  self.assertIn('if (!loaderOpen || retry != attempt) return@LaunchedEffect',self.ui)
  self.assertIn('if (loaderOpen && retry == attempt) failed = true',self.ui)
  self.assertIn('catch (e: kotlinx.coroutines.CancellationException)',self.ui)
 def test_loading_controls_reject_loaded_closed_or_superseded_attempt(self):
  self.assertIn('val renderedRetry = retry',self.ui)
  self.assertIn('if (loaderOpen && !loaded) closeLoader()',self.ui)
  self.assertIn('onDismissRequest = dismissLoading',self.ui)
  self.assertIn('if (loaderOpen && !loaded && failed && retry == renderedRetry)',self.ui)
  self.assertIn('onClick = dismissLoading',self.ui)
if __name__=='__main__':unittest.main(verbosity=2)
