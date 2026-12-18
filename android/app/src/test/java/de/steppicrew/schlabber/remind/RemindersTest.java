package de.steppicrew.schlabber.remind;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import java.util.Calendar;

import org.junit.Test;

public class RemindersTest {
    private static long at(int day, int hour, int minute) {
        Calendar c = Calendar.getInstance();
        c.clear();
        c.set(2026, Calendar.DECEMBER, day, hour, minute);
        return c.getTimeInMillis();
    }

    @Test
    public void nextSlotLaterToday() {
        assertArrayEquals(new long[] {at(16, 17, 0), 4}, Reminders.nextSlot(at(16, 16, 44), 9, 21, 120));
    }

    @Test
    public void nextSlotSkipsOneDueWithinAMinute() {
        assertArrayEquals(new long[] {at(16, 19, 0), 5}, Reminders.nextSlot(at(16, 16, 59) + 30_000, 9, 21, 120));
    }

    @Test
    public void nextSlotTomorrowAfterTheLast() {
        assertArrayEquals(new long[] {at(17, 9, 0), 0}, Reminders.nextSlot(at(16, 21, 5), 9, 21, 120));
    }

    @Test
    public void ninetyMinutes() {
        assertArrayEquals(new long[] {at(16, 10, 30), 1}, Reminders.nextSlot(at(16, 9, 10), 9, 21, 90));
    }

    @Test
    public void noSlotsForNonsense() {
        assertNull(Reminders.nextSlot(at(16, 9, 0), 9, 21, 0));
    }

    @Test
    public void dayKeyFollowsDayStart() {
        assertEquals("2026-12-16", Reminders.dayKey(at(16, 23, 0), 0));
        assertEquals("2026-12-15", Reminders.dayKey(at(16, 2, 0), 3));
    }

    @Test
    public void quietWhenAheadOfSchedule() {
        // 9 to 21 o'clock every 2 hours, goal 2400: by 14:00 the 12:00 reminder expects 1000 ml
        assertEquals(false, Reminders.behind(at(16, 12, 0), 1920, 2400, 9, 21, 120));
        assertEquals(true, Reminders.behind(at(16, 12, 0), 900, 2400, 9, 21, 120));
    }

    @Test
    public void firstReminderOfTheDay() {
        assertEquals(true, Reminders.behind(at(16, 9, 0), 0, 2400, 9, 21, 120));
        assertEquals(false, Reminders.behind(at(16, 9, 0), 500, 2400, 9, 21, 120));
    }

    @Test
    public void lastReminderWantsTheWholeGoal() {
        assertEquals(true, Reminders.behind(at(16, 21, 0), 2300, 2400, 9, 21, 120));
    }

    @Test
    public void unknownGoalStillReminds() {
        assertEquals(true, Reminders.behind(at(16, 12, 0), 5000, 0, 9, 21, 120));
    }
}
