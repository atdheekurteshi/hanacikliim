"""Static release-policy audit only: does not execute Android, Room or backup."""
from pathlib import Path
import copy
import re
import unittest
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
ANDROID = '{http://schemas.android.com/apk/res/android}'
DOMAINS = {'root', 'file', 'database', 'sharedpref', 'external', 'device_root',
           'device_file', 'device_database', 'device_sharedpref'}


def require_excluded(section):
    if section is None:
        raise ValueError('Missing backup mode defaults to inclusion')
    if section.findall('include'):
        raise ValueError('No explicit inclusion is approved for health data')
    excluded = {e.attrib.get('domain') for e in section.findall('exclude')
                if e.attrib.get('path') in ('.', './')}
    if excluded != DOMAINS:
        raise ValueError('Every supported data domain must be excluded recursively')


class NativePolicyAudit(unittest.TestCase):
    def setUp(self):
        self.manifest = ET.parse(ROOT / 'app/src/main/AndroidManifest.xml')
        self.legacy = ET.parse(ROOT / 'app/src/main/res/xml/backup_rules.xml').getroot()
        self.modern = ET.parse(ROOT / 'app/src/main/res/xml/data_extraction_rules.xml').getroot()

    def test_manifest_disables_backup_and_wires_both_versioned_rules(self):
        app = self.manifest.getroot().find('application')
        self.assertEqual(app.get(ANDROID + 'allowBackup'), 'false')
        self.assertEqual(app.get(ANDROID + 'fullBackupContent'), '@xml/backup_rules')
        self.assertEqual(app.get(ANDROID + 'dataExtractionRules'), '@xml/data_extraction_rules')
        self.assertIsNone(app.get(ANDROID + 'backupAgent'))

    def test_all_three_modes_exclude_all_nine_domains(self):
        self.assertEqual(self.legacy.tag, 'full-backup-content')
        self.assertEqual(self.modern.tag, 'data-extraction-rules')
        for section in [self.legacy, self.modern.find('cloud-backup'), self.modern.find('device-transfer')]:
            require_excluded(section)
        # There is no approved iOS identity/transfer counterpart to configure.
        self.assertIsNone(self.modern.find('cross-platform-transfer'))

    def test_missing_mode_or_any_exclusion_is_rejected(self):
        with self.assertRaises(ValueError):
            require_excluded(None)
        for section in [self.legacy, self.modern.find('cloud-backup'), self.modern.find('device-transfer')]:
            for child in list(section):
                altered = copy.deepcopy(section)
                altered.remove(next(e for e in altered if e.attrib == child.attrib))
                with self.assertRaises(ValueError):
                    require_excluded(altered)
            altered = copy.deepcopy(section)
            ET.SubElement(altered, 'include', domain='database', path='hena_database')
            with self.assertRaises(ValueError):
                require_excluded(altered)

    def test_room_keeps_existing_database_name_without_destructive_fallback(self):
        provider = (ROOT / 'app/src/main/java/com/example/data/DatabaseProvider.kt').read_text()
        # Ignore comments; this checks builder policy, not Kotlin/Room execution.
        code = re.sub(r'//[^\n]*|/\*.*?\*/', '', provider, flags=re.S)
        self.assertIn('"hena_database"', code)
        self.assertNotRegex(code, r'\.fallbackToDestructiveMigration\w*\s*\(')
        self.assertNotIn('deleteDatabase', code)
        self.assertIn('.build()', code)


if __name__ == '__main__':
    unittest.main(verbosity=2)
