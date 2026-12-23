"""Static source integration only; Kotlin/Room/Compose/device NOT executed."""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]/'app/src/main/java/com/example'

class QuickStartSource(unittest.TestCase):
    def setUp(self):
        self.ui=(ROOT/'MainActivity.kt').read_text()
        self.vm=(ROOT/'viewmodel/HenaViewModel.kt').read_text()
        self.dash=self.ui.split('fun SotDashboard(',1)[1].split('fun WaterTrackerCard(',1)[0]

    def test_no_automatic_overwrite_method_or_caller_survives(self):
        self.assertNotIn('togglePeriodStartToday',self.ui+self.vm)
        self.assertNotIn('Cikli filloi sot!',self.vm)
        shortcut=self.dash.split('// Open the confirmed daily editor;',1)[1]
        self.assertNotIn('insertPeriodDay',shortcut)
        self.assertNotIn('insertSetting',shortcut)
        self.assertNotIn('PeriodDay(',shortcut)

    def test_today_is_captured_on_open_not_recomputed_during_save(self):
        self.assertIn('var quickLogDate by remember { mutableStateOf<LocalDate?>(null) }',self.dash)
        self.assertIn('if (quickLogDate == null) quickLogDate = LocalDate.now()',self.dash)
        self.assertIn('quickLogDate?.let { date ->\n            key(date)',self.dash)
        self.assertIn('LoadSymptomLogDialog(viewModel, date, onDismiss = { quickLogDate = null })',self.dash)
        self.assertNotIn('quickLogDate by rememberSaveable',self.dash)

    def test_entry_loads_saved_baseline_without_preset_symptoms(self):
        loader=self.ui.split('fun LoadSymptomLogDialog(',1)[1].split('@OptIn(ExperimentalLayoutApi::class)',1)[0]
        self.assertIn('val savedBaseline = viewModel.loadDayForEdit(logDate)',loader)
        self.assertIn('SymptomLogDialog(viewModel, logDate, baseline, closeLoader)',loader)
        editor=self.ui.split('fun SymptomLogDialog(',1)[1].split('// 2. CONFIG SETTINGS',1)[0]
        for value in ['existingLog?.flow ?: 0','existingLog?.pain ?: 0','existingLog?.mood ?: ""','existingLog?.notes ?: ""','addAll(existingLog.symptoms.split(","))']:
            self.assertIn(value,editor)

    def test_copy_and_final_action_require_existing_confirmed_save_flow(self):
        self.assertIn('Regjistro të dhënat e sotme',self.dash)
        self.assertIn('Hapja ose anulimi nuk ruan ndryshime.',self.dash)
        self.assertNotIn('Filluan periodat sot!',self.dash)
        editor=self.ui.split('fun SymptomLogDialog(',1)[1].split('// 2. CONFIG SETTINGS',1)[0]
        self.assertIn('DailySaveResult.SAVED -> {',editor)
        self.assertIn('saving = false\n                                                dismiss()',editor)
        self.assertIn('DailySaveResult.CONFLICT -> saveError',editor)
        self.assertIn('DailySaveResult.FAILED -> saveError',editor)
        self.assertIn('val dismiss = { if (editorOpen && !saving) { editorOpen = false; onDismiss() } }',editor)

if __name__=='__main__':unittest.main(verbosity=2)
