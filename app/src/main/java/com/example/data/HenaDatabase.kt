package com.example.data

import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Transaction
import java.time.LocalDate
import androidx.room.RoomDatabase
import kotlinx.coroutines.flow.Flow

@Entity(tableName = "period_days")
data class PeriodDay(
    @PrimaryKey val dateString: String, // Formatted as "yyyy-MM-dd"
    val flow: Int,                      // 0 = none, 1 = light, 2 = medium, 3 = heavy
    val pain: Int,                      // 0 = none, 1 = mild, 2 = moderate, 3 = severe
    val mood: String,                  // e.g. "E lumtur", "E qetë", "E lodhur", "Nën tension", "Me dhimbje", "E ndjeshme"
    val symptoms: String,              // comma-separated, e.g. "Dhimbje koke,Fryrje,Dhimbjet e barkut"
    val notes: String
)

@Entity(tableName = "app_settings")
data class AppSetting(
    @PrimaryKey val key: String,
    val value: String
)

@Entity(tableName = "cycle_periods")
data class CyclePeriod(
    @PrimaryKey(autoGenerate = true) val id: Int = 0,
    val startDateString: String, // Formatted as "yyyy-MM-dd"
    val endDateString: String?   // Formatted as "yyyy-MM-dd", null if ongoing
)

@Dao
abstract class PeriodDao {
    @Query("SELECT * FROM period_days ORDER BY dateString DESC")
    abstract fun getAllPeriodDaysFlow(): Flow<List<PeriodDay>>

    @Query("SELECT * FROM period_days ORDER BY dateString DESC")
    abstract suspend fun getAllPeriodDays(): List<PeriodDay>

    @Query("SELECT * FROM period_days WHERE dateString = :dateString LIMIT 1")
    abstract suspend fun getPeriodDay(dateString: String): PeriodDay?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    abstract suspend fun insertPeriodDay(periodDay: PeriodDay)

    @Query("DELETE FROM period_days WHERE dateString = :dateString")
    abstract suspend fun deletePeriodDay(dateString: String)

    @Query("SELECT * FROM app_settings")
    abstract fun getAllSettingsFlow(): Flow<List<AppSetting>>

    @Query("SELECT * FROM app_settings WHERE `key` = :key LIMIT 1")
    abstract suspend fun getSetting(key: String): AppSetting?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    abstract suspend fun insertSetting(setting: AppSetting)

    /** Saves all of the settings or none of them. */
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    abstract suspend fun insertSettings(settings: List<AppSetting>)

    @Query("SELECT * FROM cycle_periods ORDER BY startDateString DESC")
    abstract fun getAllCyclePeriodsFlow(): Flow<List<CyclePeriod>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    abstract suspend fun insertCyclePeriod(cyclePeriod: CyclePeriod): Long

    @Query("SELECT * FROM cycle_periods WHERE id = :id LIMIT 1")
    abstract suspend fun getCyclePeriod(id: Int): CyclePeriod?

    @Query("SELECT * FROM cycle_periods WHERE startDateString = :start")
    abstract suspend fun getCyclesStarting(start: String): List<CyclePeriod>

    @Transaction
    open suspend fun saveConfirmedCycle(cycle: CyclePeriod, expected: CyclePeriod?): Boolean {
        require((expected == null && cycle.id == 0) || (expected != null && expected.id == cycle.id))
        if (expected != null && getCyclePeriod(cycle.id) != expected) return false
        // Also blocks a second create after an uncertain acknowledgement.
        if (getCyclesStarting(cycle.startDateString).any { it.id != cycle.id || expected == null }) return false
        val id = insertCyclePeriod(cycle)
        check(id in 1L..Int.MAX_VALUE.toLong())
        val written = cycle.copy(id = id.toInt())
        val anchor = getSetting("last_period_start")?.value
        if (anchor.isNullOrEmpty() || LocalDate.parse(cycle.startDateString).isAfter(LocalDate.parse(anchor))) {
            insertSetting(AppSetting("last_period_start", cycle.startDateString))
            check(getSetting("last_period_start")?.value == cycle.startDateString)
        }
        check(getCyclePeriod(written.id) == written) { "Cycle save readback mismatch" }
        return true
    }

    @Query("DELETE FROM cycle_periods WHERE id = :id")
    abstract suspend fun deleteCyclePeriod(id: Int)

    @Transaction
    open suspend fun deleteConfirmedCycle(expected: CyclePeriod): Boolean {
        require(expected.id > 0)
        if (getCyclePeriod(expected.id) != expected) return false
        deleteCyclePeriod(expected.id)
        check(getCyclePeriod(expected.id) == null) { "Cycle delete readback mismatch" }
        return true
    }
    // The baseline comparison and all writes/readback run under one Room transaction.
    @Transaction
    open suspend fun saveConfirmedDay(log: PeriodDay, expected: PeriodDay?): Boolean {
        require(expected == null || expected.dateString == log.dateString)
        if (getPeriodDay(log.dateString) != expected) return false
        insertPeriodDay(log)
        if (log.flow > 0) {
            val anchor = getSetting("last_period_start")?.value
            if (anchor.isNullOrEmpty() || LocalDate.parse(log.dateString).isBefore(LocalDate.parse(anchor))) {
                insertSetting(AppSetting("last_period_start", log.dateString))
            }
        }
        check(getPeriodDay(log.dateString) == log) { "Daily save readback mismatch" }
        return true
    }
    @Transaction
    open suspend fun deleteConfirmedDay(expected: PeriodDay): Boolean {
        require(LocalDate.parse(expected.dateString).toString() == expected.dateString)
        if (getPeriodDay(expected.dateString) != expected) return false
        deletePeriodDay(expected.dateString)
        check(getPeriodDay(expected.dateString) == null) { "Daily delete readback mismatch" }
        return true
    }

}

@Database(entities = [PeriodDay::class, AppSetting::class, CyclePeriod::class], version = 2, exportSchema = true)
abstract class HenaDatabase : RoomDatabase() {
    abstract fun periodDao(): PeriodDao
}

class PeriodRepository(private val periodDao: PeriodDao) {
    suspend fun deleteConfirmedCycle(expected: CyclePeriod): Boolean =
        periodDao.deleteConfirmedCycle(expected)
    suspend fun saveConfirmedCycle(cycle: CyclePeriod, expected: CyclePeriod?): Boolean =
        periodDao.saveConfirmedCycle(cycle, expected)
    val allPeriodDays: Flow<List<PeriodDay>> = periodDao.getAllPeriodDaysFlow()
    val allSettings: Flow<List<AppSetting>> = periodDao.getAllSettingsFlow()
    val allCyclePeriods: Flow<List<CyclePeriod>> = periodDao.getAllCyclePeriodsFlow()

    suspend fun getPeriodDay(dateString: String): PeriodDay? {
        return periodDao.getPeriodDay(dateString)
    }

    suspend fun insertPeriodDay(periodDay: PeriodDay) {
        periodDao.insertPeriodDay(periodDay)
    }

    suspend fun saveConfirmedDay(log: PeriodDay, expected: PeriodDay?): Boolean {
        return periodDao.saveConfirmedDay(log, expected)
    }

    suspend fun deleteConfirmedDay(expected: PeriodDay): Boolean =
        periodDao.deleteConfirmedDay(expected)

    suspend fun getSetting(key: String): String? {
        return periodDao.getSetting(key)?.value
    }

    suspend fun insertSetting(key: String, value: String) {
        periodDao.insertSetting(AppSetting(key, value))
    }

    suspend fun insertSettings(values: Map<String, String>) {
        periodDao.insertSettings(values.map { (key, value) -> AppSetting(key, value) })
    }

    suspend fun insertCyclePeriod(cyclePeriod: CyclePeriod) {
        periodDao.insertCyclePeriod(cyclePeriod)
    }

}
