package com.example.data

import android.content.Context
import androidx.room.Room

object DatabaseProvider {
    @Volatile
    private var INSTANCE: HenaDatabase? = null

    fun getDatabase(context: Context): HenaDatabase {
        return INSTANCE ?: synchronized(this) {
            // A reminder and the screen can both get here first; they must share one database.
            INSTANCE?.let { return it }
            val instance = Room.databaseBuilder(
                context.applicationContext,
                HenaDatabase::class.java,
                "hena_database"
            )
                // Preserve the database if an upgrade path is missing. A verified
                // migration is required before release; never erase health data
                // to make an incompatible schema open successfully.
                // The schema of every released version is kept in app/schemas.
                .build()
            INSTANCE = instance
            instance
        }
    }

    @Volatile
    private var repositoryInstance: PeriodRepository? = null

    fun getRepository(context: Context): PeriodRepository {
        return repositoryInstance ?: synchronized(this) {
            repositoryInstance?.let { return it }
            val db = getDatabase(context)
            val repo = PeriodRepository(db.periodDao())
            repositoryInstance = repo
            repo
        }
    }
}
