"""Static Kotlin source wiring only; NOT Kotlin/Compose/Room/device execution."""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]/'app/src/main/java/com/example'
class EditorOwnershipSource(unittest.TestCase):
 def setUp(self):self.ui=(ROOT/'MainActivity.kt').read_text().split('fun SymptomLogDialog(',1)[1].split('// 2. CONFIG SETTINGS',1)[0]
 def test_closed_state_is_revoked_before_parent_dismiss_and_on_dispose(self):
  self.assertIn('var editorOpen by remember(logDate, viewModel)',self.ui)
  self.assertIn('DisposableEffect(logDate, viewModel)',self.ui)
  self.assertIn('onDispose { editorOpen = false }',self.ui)
  self.assertIn('if (editorOpen && !saving) { editorOpen = false; onDismiss() }',self.ui)
 def test_draft_fields_baseline_and_pending_state_are_date_and_model_keyed(self):
  self.assertIn('val baseline = remember(logDate, viewModel) { existingLog }',self.ui)
  for name in ['saving','saveError','flow','pain','mood','notes']:
   self.assertRegex(self.ui,rf'var {name} by remember\(logDate, viewModel\)')
  self.assertIn('val activeSymptoms = remember(logDate, viewModel)',self.ui)
 def test_save_rejects_closed_editor_before_request_and_after_suspend(self):
  save=self.ui.split('val submittedNotes = notes',1)[1]
  self.assertIn('if (editorOpen && !saving)',self.ui)
  self.assertIn('val result = viewModel.saveLog(logDate, baseline',save)
  self.assertLess(save.index('if (!editorOpen) return@launch'),save.index('when (result)'))
  self.assertIn('DailySaveResult.SAVED -> {',save)
  self.assertIn('saving = false\n                                                dismiss()',save)
  self.assertIn('if (editorOpen) saving = false',save)
 def test_closed_fields_and_symptom_actions_cannot_mutate_draft(self):
  for name,value in [('flow','index'),('pain','index'),('mood','m'),('notes','it')]:
   self.assertIn(f'if (editorOpen && !saving) {name} = {value}',self.ui)
  self.assertIn('if (!editorOpen || saving) return@clickable',self.ui)
if __name__=='__main__':unittest.main(verbosity=2)
