"""Source wiring audit only; does not execute Kotlin, Room, Compose or Android."""
from pathlib import Path
import unittest
ROOT = Path(__file__).resolve().parents[1] / 'app/src/main/java/com/example'

class NativeSaveSource(unittest.TestCase):
    def test_date_is_explicit_and_not_mutable_selection(self):
        s = (ROOT/'viewmodel/HenaViewModel.kt').read_text().split('suspend fun saveLog(',1)[1].split('fun deleteLog',1)[0]
        self.assertIn('date: LocalDate', s)
        self.assertNotIn('_selectedDate', s)
        self.assertIn('repository.saveConfirmedDay(log, expected)', s)
        self.assertIn('throw e', s)

    def test_baseline_and_readback_are_inside_transaction(self):
        s = (ROOT/'data/HenaDatabase.kt').read_text()
        self.assertIn('@Transaction\n    open suspend fun saveConfirmedDay', s)
        t=s.split('open suspend fun saveConfirmedDay',1)[1].split('@Database',1)[0]
        self.assertLess(t.index('getPeriodDay(log.dateString) != expected'), t.index('insertPeriodDay(log)'))
        self.assertIn('check(getPeriodDay(log.dateString) == log)', t)
        self.assertIn('insertSetting(AppSetting("last_period_start", log.dateString))', t)

    def test_only_confirmed_result_dismisses_and_failures_retain_draft(self):
        s=(ROOT/'MainActivity.kt').read_text().split('fun SymptomLogDialog(',1)[1].split('// 2. CONFIG SETTINGS',1)[0]
        self.assertIn('DailySaveResult.SAVED -> {', s)
        self.assertIn('DailySaveResult.CONFLICT -> saveError', s)
        self.assertIn('DailySaveResult.FAILED -> saveError', s)
        self.assertIn('val dismiss = { if (editorOpen && !saving) { editorOpen = false; onDismiss() } }', s)
        self.assertIn('finally {\n                                        if (editorOpen) saving = false', s)

    def test_date_key_and_input_snapshot_are_wired(self):
        s=(ROOT/'MainActivity.kt').read_text()
        self.assertIn('key(selectedDate) { LoadSymptomLogDialog(', s)
        self.assertIn('val baseline = remember(logDate, viewModel) { existingLog }', s)
        self.assertLess(s.index('val submittedNotes = notes'),s.index('val result = viewModel.saveLog(logDate, baseline'))
        self.assertIn('onValueChange = { if (editorOpen && !saving) notes = it }',s)

    def test_editor_requires_direct_read_not_nullable_stream_default(self):
        s=(ROOT/'MainActivity.kt').read_text()
        wrapper=s.split('fun LoadSymptomLogDialog(',1)[1].split('@OptIn(ExperimentalLayoutApi::class)',1)[0]
        self.assertIn('LaunchedEffect(logDate, viewModel, retry)', wrapper)
        self.assertLess(wrapper.index('val savedBaseline = viewModel.loadDayForEdit(logDate)'), wrapper.index('loaded = true'))
        self.assertIn('if (loaderOpen && loaded) {\n        SymptomLogDialog(viewModel, logDate, baseline, closeLoader)', wrapper)
        self.assertNotIn('selectedPeriodDay.collectAsStateWithLifecycle()',s)
        self.assertNotIn('existingLog = selectedDayLog',s)

    def test_loading_failure_retry_and_cancel_do_not_write(self):
        s=(ROOT/'MainActivity.kt').read_text().split('fun LoadSymptomLogDialog(',1)[1].split('@OptIn(ExperimentalLayoutApi::class)',1)[0]
        self.assertIn('catch (e: kotlinx.coroutines.CancellationException) {\n            throw e',s)
        self.assertIn('failed = true',s)
        self.assertIn('failed = false; retry += 1',s)
        self.assertIn('onDismissRequest = dismissLoading',s)
        self.assertNotIn('saveLog(',s)
        self.assertNotIn('rememberSaveable',s)

    def test_read_is_explicit_date_access_guarded_and_cancellation_checked(self):
        s=(ROOT/'viewmodel/HenaViewModel.kt').read_text().split('suspend fun loadDayForEdit(',1)[1].split('suspend fun saveLog(',1)[0]
        self.assertEqual(s.count('check(accessState.value.canShowContent)'),2)
        self.assertIn('repository.getPeriodDay(date.format(DateTimeFormatter.ISO_LOCAL_DATE))',s)
        self.assertLess(s.index('getPeriodDay('),s.index('currentCoroutineContext().ensureActive()'))
        self.assertNotIn('insert',s)
        self.assertNotIn('_selectedDate',s)

if __name__=='__main__':unittest.main(verbosity=2)
