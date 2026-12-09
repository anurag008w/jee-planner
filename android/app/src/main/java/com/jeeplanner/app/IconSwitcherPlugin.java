package com.jeeplanner.app;

import android.content.ComponentName;
import android.content.pm.PackageManager;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "IconSwitcher")
public class IconSwitcherPlugin extends Plugin {
    private static final String[] IDS = {"monogram", "climber", "chess", "crown", "hourglass", "target"};

    @PluginMethod
    public void setIcon(PluginCall call) {
        String id = call.getString("id", "monogram");
        String pkg = getContext().getPackageName();
        PackageManager pm = getContext().getPackageManager();
        boolean known = false;
        for (String other : IDS) {
            if (other.equals(id)) known = true;
        }
        if (!known) {
            call.reject("unknown icon");
            return;
        }
        for (String other : IDS) {
            ComponentName cn = new ComponentName(pkg, pkg + ".icon_" + other);
            pm.setComponentEnabledSetting(
                cn,
                other.equals(id)
                    ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED
                    : PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                PackageManager.DONT_KILL_APP
            );
        }
        call.resolve();
    }
}
