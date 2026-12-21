package ca.torontonext.transit.mapspreview

// Only the GTFS-Realtime fields used by the widget are interpreted.
internal object ArrivalWidgetFeed {
    private class Wire(private val bytes: ByteArray) {
        val fields = HashMap<Int, MutableList<Any>>()
        private var pos = 0
        private fun read(): Long {
            var value = 0L
            for (i in 0..9) {
                require(pos < bytes.size)
                val b = bytes[pos++].toInt() and 255
                require(i < 9 || b <= 1)
                value = value or ((b and 127).toLong() shl (7*i))
                if (b < 128) return value
            }
            error("Invalid varint")
        }
        private fun take(n: Long): ByteArray {
            require(n in 0..(bytes.size-pos).toLong())
            return bytes.copyOfRange(pos, pos+n.toInt()).also { pos += n.toInt() }
        }
        init {
            while (pos < bytes.size) {
                val k = read()
                require(k in 8..4294967295L)
                val v: Any = when (k.toInt() and 7) {
                    0 -> read()
                    1 -> { take(8); continue }
                    2 -> take(read())
                    5 -> { take(4); continue }
                    else -> error("Invalid wire")
                }
                fields.getOrPut((k ushr 3).toInt()) { ArrayList() }.add(v)
            }
        }
        fun n(k: Int) = fields[k]?.firstOrNull() as? Long
        fun s(k: Int) = (fields[k]?.firstOrNull() as? ByteArray)?.decodeToString().orEmpty()
        fun one(k: Int) = (fields[k]?.firstOrNull() as? ByteArray)?.let(::Wire)
        fun many(k: Int) = fields[k].orEmpty().asSequence().mapNotNull { (it as? ByteArray)?.let(::Wire) }
    }

    data class Pattern(val direction: String, val stops: List<String>)
    data class Selection(val route: String, val stop: String, val direction: String, val stops: List<String>, val alternatives: List<Pattern>)

    private fun ordered(expected: List<String>, actual: List<String>): Boolean {
        var i = 0
        for (s in expected) if (i < actual.size && actual[i] == s) i++
        return i == actual.size
    }

    data class Slot(val at: Long, val scheduled: Boolean)

    fun slots(live: List<Long>, schedule: List<Long>, now: Long): List<Slot> {
        val liveSlots = live.filter { it in now..now+7200 }.distinctBy { it / 60 }.sorted().take(2)
        // Do not present the timetable entry for an imminent live bus as a second vehicle.
        val after = liveSlots.lastOrNull()?.plus(360) ?: now-1
        val planned = schedule.filter { it > after && it in now..now+10800 }
            .distinctBy { it / 60 }.sorted().take(2-liveSlots.size)
        return liveSlots.map { Slot(it, false) } + planned.map { Slot(it, true) }
    }

    fun times(raw: ByteArray, selection: Selection, now: Long): List<Long> {
        val feed = Wire(raw)
        val updated = feed.one(1)?.n(3) ?: error("No timestamp")
        require(updated in now-150..now+150)
        val results = sortedSetOf<Long>()
        val end = selection.stops.last()
        for (e in feed.many(2)) {
            if (e.n(2) == 1L) continue
            val update = e.one(3) ?: continue
            val descriptor = update.one(1) ?: continue
            if (descriptor.s(1).isEmpty() || descriptor.s(5) != selection.route || descriptor.n(4) in listOf(3L, 7L)) continue
            val direction = descriptor.n(6)?.toString()
            if (direction != null && selection.direction.isNotEmpty() && direction != selection.direction) continue
            val stops = update.many(2).filter { it.s(4).isNotEmpty() && it.n(5) !in listOf(1L, 2L) }.toList()
            for ((i, st) in stops.withIndex()) {
                if (i >= stops.lastIndex || st.s(4) != selection.stop) continue
                val at = st.one(3)?.n(2)?.takeIf { it > 0 } ?: st.one(2)?.n(2) ?: continue
                if (at !in now..now+7200) continue
                val path = stops.subList(i, stops.size).map { it.s(4) }
                if (!ordered(selection.stops, path)) continue
                if (path.last() != end) {
                    val possible = selection.alternatives.filter { ordered(it.stops, path) }
                    val relevant = possible.filter { it.stops.lastOrNull() == path.last() }.ifEmpty { possible }
                    if (relevant.isEmpty() || relevant.any { it.direction != selection.direction || it.stops.lastOrNull() != end }) continue
                }
                results.add(at)
            }
        }
        return results.take(3)
    }
}