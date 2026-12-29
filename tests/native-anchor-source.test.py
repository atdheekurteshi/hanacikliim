"""Static integration audit only. Does not execute Kotlin/Compose/Room."""
from pathlib import Path
import unittest
ROOT = Path(__file__).resolve().parents[1] / 'app/src/main/java/com/example'

class NativeAnchorSource(unittest.TestCase):
    def setUp(self):
        self.vm=(ROOT/'viewmodel/HenaViewModel.kt').read_text()
        self.ui=(ROOT/'MainActivity.kt').read_text()

    def test_initialization_does_not_invent_health_date(self):
        init=self.vm.split('    init {',1)[1].split('    fun selectDate',1)[0]
        self.assertNotIn('last_period_start',init)
        self.assertNotIn('minusDays',init)

    def test_missing_invalid_or_out_of_range_input_returns_neutral_before_math(self):
        state=self.vm.split('fun getCycleState(',1)[1].split('// Static Albanian utility',1)[0]
        self.assertIn('catch (_: Exception) { null }',state)
        self.assertIn('lastStart == null || cLen !in 15..45 || pLen !in 2..10',state)
        self.assertLess(state.index('return CycleState('),state.index('ChronoUnit.DAYS.between'))
        self.assertIn('cycleDay = 0',state)
        self.assertNotIn('catch (e: Exception) {\n            LocalDate.now()',state)

    def test_dashboard_observes_and_passes_current_settings(self):
        dash=self.ui.split('fun SotDashboard(',1)[1].split('// --- TAB 2:',1)[0]
        self.assertIn('viewModel.lastPeriodStart.collectAsStateWithLifecycle()',dash)
        self.assertIn('viewModel.periodLength.collectAsStateWithLifecycle()',dash)
        self.assertIn('getCycleState(selectedDashboardDate, lastPeriodStartStr, cycleLengthVal, periodLengthVal)',dash)
        self.assertIn('getCycleState(date, lastPeriodStartStr, cycleLengthVal, periodLengthVal)',dash)

    def test_indicator_values_do_not_display_zero_day_estimates_for_neutral_state(self):
        dash=self.ui.split('fun SotDashboard(',1)[1].split('// --- TAB 2:',1)[0]
        guard=dash.index('if (cycleState.cycleDay > 0) {')
        end=dash.index('\n        }\n',guard)
        for value in ['inDays(cycleState.nextPeriodDaysLeft)','inDays(cycleState.ovulationDayLeft)']:
            self.assertEqual(dash.count(value),1)
            self.assertTrue(guard<dash.index(value)<end)
        self.assertIn('if (hasCycle) "Dita ${cycleState.cycleDay}" else "Ende pa të dhëna"',dash)

    def test_calendar_checks_date_and_lengths_before_modulo(self):
        cal=self.ui.split('fun KalendariView(',1)[1].split('fun DetailBadgeRow',1)[0]
        self.assertIn('catch (_: Exception) { null }',cal)
        self.assertLess(cal.index('lastStart != null && cycleLengthVal in 15..45 && periodLengthVal in 2..10'),cal.index('daysDiff % cycleLengthVal'))

if __name__=='__main__': unittest.main(verbosity=2)
