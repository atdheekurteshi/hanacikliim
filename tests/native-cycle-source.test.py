"""Static wiring audit; does not compile or execute Kotlin/Room/Compose."""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]/'app/src/main/java/com/example'

class NativeCycleSource(unittest.TestCase):
    def setUp(self):
        self.dao=(ROOT/'data/HenaDatabase.kt').read_text()
        self.vm=(ROOT/'viewmodel/HenaViewModel.kt').read_text()
        self.ui=(ROOT/'MainActivity.kt').read_text().split('fun CycleLoggingComponent(',1)[1].split('fun CycleIndicatorItem(',1)[0]

    def test_baseline_and_same_start_guards_precede_insert_inside_transaction(self):
        self.assertIn('@Transaction\n    open suspend fun saveConfirmedCycle',self.dao)
        body=self.dao.split('open suspend fun saveConfirmedCycle(',1)[1].split('@Query("DELETE FROM cycle_periods',1)[0]
        self.assertLess(body.index('getCyclePeriod(cycle.id) != expected'),body.index('insertCyclePeriod(cycle)'))
        self.assertLess(body.index('getCyclesStarting(cycle.startDateString)'),body.index('insertCyclePeriod(cycle)'))
        self.assertIn('expected == null',body)

    def test_generated_id_anchor_and_cycle_readback_are_in_transaction(self):
        self.assertIn('insertCyclePeriod(cyclePeriod: CyclePeriod): Long',self.dao)
        self.assertIn('val written = cycle.copy(id = id.toInt())',self.dao)
        self.assertIn('check(getSetting("last_period_start")?.value == cycle.startDateString)',self.dao)
        self.assertIn('check(getCyclePeriod(written.id) == written)',self.dao)

    def test_viewmodel_waits_returns_result_and_rethrows_cancellation(self):
        body=self.vm.split('suspend fun saveCyclePeriod(',1)[1].split('fun deleteCyclePeriod(',1)[0]
        self.assertNotIn('viewModelScope.launch',body)
        self.assertIn('repository.saveConfirmedCycle(cycle, expected)',body)
        self.assertIn('accessState.value.canShowContent',body)
        self.assertIn('endDate.isBefore(startDate)',body)
        self.assertIn('catch (e: CancellationException) {\n            throw e',body)

    def test_quick_actions_only_prepare_form(self):
        quick=self.ui.split('// Quick log helper actions',1)[1].split('// Start Date Input',1)[0]
        self.assertNotIn('viewModel.saveCyclePeriod',quick)
        self.assertNotIn('viewModel.updateCyclePeriod',quick)
        self.assertIn('editingBaseline = activeOngoingCycle',quick)
        self.assertIn('Kontrolloni datat dhe shtypni Ruaj.',quick)

    def test_save_captures_baseline_and_only_success_resets_form(self):
        action=self.ui.split('// Main Save/Update button',1)[1].split('// Divider and history list',1)[0]
        self.assertLess(action.index('val submittedBaseline = editingBaseline'),action.index('saveScope.launch'))
        self.assertIn('viewModel.saveCyclePeriod(parsedStart, parsedEnd, submittedBaseline)',action)
        self.assertIn('CycleSaveResult.SAVED -> {',action)
        failed=action.split('CycleSaveResult.CONFLICT',1)[1]
        self.assertNotIn('editingCycleId = null',failed)
        self.assertNotIn('endDateInput = ""',failed)
        self.assertIn('finally {\n                                    saving = false',action)

    def test_pending_controls_and_history_baseline_are_wired(self):
        self.assertIn('if (saving || deleteTarget != null) return@Button',self.ui)
        self.assertIn('if (saving || deleteTarget != null) return@IconButton',self.ui)
        self.assertIn('if (saving || deleteTarget != null) return@clickable',self.ui)
        self.assertIn('if (saving || deleteTarget != null) return@OutlinedTextField',self.ui)
        self.assertIn('if (saving || deleteTarget != null) return@Checkbox',self.ui)
        self.assertGreaterEqual(self.ui.count('editingBaseline = cycle'),2)
        self.assertIn('else if (saving) "Duke ruajtur…"',self.ui)

if __name__=='__main__':unittest.main(verbosity=2)
