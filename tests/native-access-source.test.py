"""Static integration assertions only, not Kotlin compilation or native behavior."""
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1] / 'app/src/main/java/com/example'

class SourceIntegration(unittest.TestCase):
    def test_root_gates_scaffold_before_pin_or_content(self):
        source = (ROOT / 'MainActivity.kt').read_text()
        root = source.split('fun HenaApp()', 1)[1].split('fun HenaBottomNavigation', 1)[0]
        self.assertIn('viewModel.accessState.collectAsState()', root)
        self.assertLess(root.index('!access.loaded || access.failed || !access.foreground'), root.index('Scaffold('))
        self.assertIn('else if (!access.canShowContent)', root)
        self.assertNotIn('isPinEnabled && !isUnlocked', root)
        self.assertIn('viewModel.retryAccessSettings()', root)

    def test_lifecycle_and_delayed_entry_use_current_attempt_ownership(self):
        source = (ROOT / 'MainActivity.kt').read_text()
        self.assertIn('Lifecycle.Event.ON_STOP) viewModel.setAppForeground(false)', source)
        self.assertIn('removeObserver(observer)', source)
        self.assertIn('key(access.epoch)', source)
        self.assertLess(source.index('val attemptEpoch ='), source.index('kotlinx.coroutines.delay(150)'))
        self.assertIn('unlockWithPin(enteredCode, attemptEpoch)', source)

    def test_settings_collector_has_failure_and_cancellation_paths(self):
        source = (ROOT / 'viewmodel/HenaViewModel.kt').read_text()
        self.assertIn('accessJob?.cancel()', source)
        self.assertIn('repository.allSettings.collect', source)
        self.assertIn('accessGate.settings(rows.associate', source)
        self.assertIn('catch (e: CancellationException)', source)
        self.assertIn('throw e', source)
        self.assertIn('_accessState.value = accessGate.fail()', source)
        self.assertNotIn('_isUnlocked', source)

if __name__ == '__main__':
    unittest.main(verbosity=2)
