"""Static source integration only; does not compile/execute Kotlin/Room/Compose."""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]/'app/src/main/java/com/example'

class CycleDeleteSource(unittest.TestCase):
    def setUp(self):
        self.dao=(ROOT/'data/HenaDatabase.kt').read_text()
        self.vm=(ROOT/'viewmodel/HenaViewModel.kt').read_text()
        self.ui=(ROOT/'MainActivity.kt').read_text().split('fun CycleLoggingComponent(',1)[1].split('fun CycleIndicatorItem(',1)[0]

    def test_exact_original_row_and_absence_readback_inside_transaction(self):
        self.assertIn('@Transaction\n    open suspend fun deleteConfirmedCycle',self.dao)
        body=self.dao.split('open suspend fun deleteConfirmedCycle(',1)[1].split('// The baseline comparison',1)[0]
        self.assertLess(body.index('getCyclePeriod(expected.id) != expected'),body.index('deleteCyclePeriod(expected.id)'))
        self.assertIn('check(getCyclePeriod(expected.id) == null)',body)
        self.assertNotIn('insertSetting',body)
        self.assertNotIn('deletePeriodDay',body)

    def test_viewmodel_waits_checks_access_and_rethrows_cancellation(self):
        body=self.vm.split('suspend fun deleteCyclePeriod(',1)[1].split('fun updateSettings(',1)[0]
        self.assertIn('expected: CyclePeriod',body)
        self.assertIn('repository.deleteConfirmedCycle(expected)',body)
        self.assertIn('accessState.value.canShowContent',body)
        self.assertIn('throw e',body)
        self.assertNotIn('viewModelScope.launch',body)

    def test_delete_icon_only_captures_target_without_clearing_editor(self):
        icon=self.ui.split('// Delete icon/button',1)[1].split('contentDescription = "Fshij ciklin"',1)[0]
        self.assertIn('deleteTarget = cycle',icon)
        self.assertNotIn('viewModel.deleteCyclePeriod',icon)
        self.assertNotIn('editingCycleId = null',icon)

    def test_confirmation_binds_rendered_target_and_cancel_never_mutates_store(self):
        modal=self.ui.split('deleteTarget?.let { target ->',1)[1]
        self.assertIn('if (saving || deleteTarget !== target || deleteEpoch != targetEpoch) return@TextButton',modal)
        self.assertEqual(modal.count('viewModel.deleteCyclePeriod(target)'),1)
        cancel=modal.split('dismissButton = {',1)[1]
        self.assertIn('deleteTarget === target',cancel)
        self.assertNotIn('viewModel.',cancel)
        self.assertNotIn('editingCycleId = null',cancel)
        self.assertIn('Shënimet ditore dhe parametrat nuk fshihen.',modal)

    def test_only_confirmed_deleted_clears_matching_draft_failure_keeps_target(self):
        modal=self.ui.split('deleteTarget?.let { target ->',1)[1]
        success=modal.split('CycleDeleteResult.DELETED -> {',1)[1].split('CycleDeleteResult.CONFLICT',1)[0]
        self.assertIn('if (editingCycleId == target.id)',success)
        self.assertIn('editingBaseline = null',success)
        failure=modal.split('CycleDeleteResult.CONFLICT',1)[1].split('dismissButton = {',1)[0]
        self.assertNotIn('deleteTarget = null',failure)
        self.assertNotIn('editingCycleId = null',failure)
        self.assertIn('finally {\n                            saving = false',failure)

    def test_each_open_owns_a_new_attempt_even_for_same_row_instance(self):
        icon=self.ui.split('// Delete icon/button',1)[1].split('contentDescription = "Fshij ciklin"',1)[0]
        self.assertLess(icon.index('deleteEpoch += 1'),icon.index('deleteTarget = cycle'))
        modal=self.ui.split('deleteTarget?.let { target ->',1)[1]
        self.assertIn('val targetEpoch = deleteEpoch',modal)
        self.assertIn('deleteEpoch != targetEpoch',modal)
        self.assertEqual(modal.count('deleteEpoch == targetEpoch'),2)

    def test_form_and_queued_events_lock_while_confirmation_is_open(self):
        form=self.ui.split('deleteTarget?.let { target ->',1)[0]
        self.assertIn('enabled = !saving && deleteTarget == null',form)
        self.assertIn('if (saving || deleteTarget != null) return@Button',form)
        self.assertIn('if (saving || deleteTarget != null) return@IconButton',form)
        self.assertIn('"Duke fshirë…" else if (saving) "Duke ruajtur…"',form)

if __name__=='__main__':unittest.main(verbosity=2)
