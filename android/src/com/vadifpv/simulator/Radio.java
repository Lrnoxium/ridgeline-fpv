package com.vadifpv.simulator;

import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;

import java.util.Arrays;
import java.util.List;

/** The first joystick-like device, with all its axes in channel order (X, Y, Z, RX, RY, RZ, throttle, rudder…). */
final class Radio {
    private int id = -1;
    private String name = "";
    private boolean known;
    private int[] axes = new int[0];
    private float[] value = new float[0];
    private final boolean[] button = new boolean[32];

    /** Makers of ordinary game controllers: Microsoft, Sony, Nintendo, Valve, 8BitDo, Razer, PDP, PowerA, Hori, Nacon, Nvidia, Google, Logitech, SteelSeries, GameSir, Backbone. */
    private static final int[] PADS = {0x045e, 0x054c, 0x057e, 0x28de, 0x2dc8, 0x1532, 0x0e6f, 0x24c6, 0x20d6, 0x0f0d, 0x146b, 0x0955, 0x18d1, 0x046d, 0x1038, 0x3537, 0x358a};

    synchronized void scan() {
        InputDevice best = null;
        int most = 2;
        for (int i : InputDevice.getDeviceIds()) {
            InputDevice d = InputDevice.getDevice(i);
            if (d == null || d.isVirtual() || (d.getSources() & InputDevice.SOURCE_JOYSTICK) != InputDevice.SOURCE_JOYSTICK) continue;
            int n = axesOf(d).length;
            if (n > most) {
                most = n;
                best = d;
            }
        }
        if (best == null) {
            id = -1;
            axes = new int[0];
            value = new float[0];
            return;
        }
        if (best.getId() == id && Arrays.equals(axesOf(best), axes)) return;
        id = best.getId();
        name = best.getName() == null ? "Kumanda" : best.getName().replace('\n', ' ').trim();
        axes = axesOf(best);
        value = new float[axes.length];
        Arrays.fill(button, false);
        known = false;
        for (int v : PADS) if (v == best.getVendorId()) known = true;
    }

    private static int[] axesOf(InputDevice d) {
        List<InputDevice.MotionRange> all = d.getMotionRanges();
        int[] a = new int[all.size()];
        int n = 0;
        for (InputDevice.MotionRange r : all) {
            if ((r.getSource() & 0x10) == 0) continue; // InputDevice.SOURCE_CLASS_JOYSTICK
            boolean twice = false;
            for (int i = 0; i < n; i++) if (a[i] == r.getAxis()) twice = true;
            if (!twice) a[n++] = r.getAxis();
        }
        a = Arrays.copyOf(a, n);
        Arrays.sort(a);
        return a;
    }

    synchronized void motion(MotionEvent e) {
        if (e.getDeviceId() != id) return;
        for (int i = 0; i < axes.length; i++) value[i] = e.getAxisValue(axes[i]);
    }

    synchronized void key(KeyEvent e) {
        if (e.getDeviceId() != id) return;
        int k = e.getKeyCode(), n = -1;
        if (k >= KeyEvent.KEYCODE_BUTTON_A && k <= KeyEvent.KEYCODE_BUTTON_MODE) n = k - KeyEvent.KEYCODE_BUTTON_A;
        else if (k >= KeyEvent.KEYCODE_BUTTON_1 && k <= KeyEvent.KEYCODE_BUTTON_16) n = 15 + k - KeyEvent.KEYCODE_BUTTON_1;
        if (n >= 0) button[n] = e.getAction() == KeyEvent.ACTION_DOWN;
    }

    /** Name, whether it is a known game controller, axes, buttons: one per line. Empty when nothing is connected. */
    synchronized String text() {
        if (id < 0) return "";
        StringBuilder b = new StringBuilder(name).append('\n').append(known ? '1' : '0').append('\n');
        for (int i = 0; i < value.length; i++) {
            if (i > 0) b.append(',');
            b.append(Math.round(value[i] * 10000f) / 10000f);
        }
        b.append('\n');
        for (boolean on : button) b.append(on ? '1' : '0');
        return b.toString();
    }
}
