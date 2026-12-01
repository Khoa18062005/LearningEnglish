package com.dolvocab.app.security;

import com.dolvocab.app.exception.TooManyRequestsException;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Giới hạn số sự kiện (đăng nhập sai, gửi OTP...) theo khóa trong một cửa sổ thời gian trượt.
 * Lưu trong bộ nhớ: đủ cho một server; nếu chạy nhiều instance cần chuyển sang Redis/MongoDB.
 */
@Component
public class RequestRateLimiter {

    private static final int MAX_KEYS = 50_000;

    private final Map<String, Deque<Instant>> events = new ConcurrentHashMap<>();

    /** Ném TooManyRequestsException nếu khóa đã đạt maxEvents trong khoảng window */
    public void check(String key, int maxEvents, Duration window, String message) {
        Deque<Instant> deque = events.get(key);
        if (deque == null) return;
        synchronized (deque) {
            prune(deque, window);
            if (deque.size() >= maxEvents) {
                Instant oldest = deque.peekFirst();
                long waitSeconds = Math.max(1, Duration.between(Instant.now(), oldest.plus(window)).getSeconds());
                throw new TooManyRequestsException(message + " Vui lòng thử lại sau " + formatWait(waitSeconds) + ".");
            }
        }
    }

    public void record(String key, Duration window) {
        if (events.size() > MAX_KEYS) {
            cleanup(window);
        }
        Deque<Instant> deque = events.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (deque) {
            prune(deque, window);
            deque.addLast(Instant.now());
        }
    }

    public void clear(String key) {
        events.remove(key);
    }

    private static void prune(Deque<Instant> deque, Duration window) {
        Instant threshold = Instant.now().minus(window);
        while (!deque.isEmpty() && deque.peekFirst().isBefore(threshold)) {
            deque.pollFirst();
        }
    }

    private void cleanup(Duration window) {
        events.entrySet().removeIf(e -> {
            synchronized (e.getValue()) {
                prune(e.getValue(), window);
                return e.getValue().isEmpty();
            }
        });
    }

    private static String formatWait(long seconds) {
        if (seconds < 60) return seconds + " giây";
        return ((seconds + 59) / 60) + " phút";
    }
}
