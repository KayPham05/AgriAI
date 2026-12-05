package com.agrivision.qatree;

import android.app.Activity;
import android.app.Instrumentation;
import android.app.UiAutomation;
import android.graphics.Rect;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.Base64;
import android.util.Xml;
import android.view.accessibility.AccessibilityNodeInfo;
import java.io.StringWriter;
import java.nio.charset.StandardCharsets;
import org.xmlpull.v1.XmlSerializer;

/** Read-only QA snapshot; avoids UiAutomator's global waitForIdle precondition. */
public final class TreeInstrumentation extends Instrumentation {
    private int count;

    @Override public void onCreate(Bundle arguments) {
        super.onCreate(arguments);
        start();
    }

    @Override public void onStart() {
        Bundle result = new Bundle();
        try {
            UiAutomation automation = getUiAutomation(UiAutomation.FLAG_DONT_SUPPRESS_ACCESSIBILITY_SERVICES);
            AccessibilityNodeInfo root = null;
            long deadline = SystemClock.uptimeMillis() + 5000;
            while (root == null && SystemClock.uptimeMillis() < deadline) {
                root = automation.getRootInActiveWindow();
                if (root == null) SystemClock.sleep(100);
            }
            if (root == null) throw new IllegalStateException("No active accessibility root");
            StringWriter buffer = new StringWriter();
            XmlSerializer xml = Xml.newSerializer();
            xml.setOutput(buffer);
            xml.startDocument("UTF-8", true);
            xml.startTag(null, "hierarchy");
            writeNode(xml, root, 0);
            xml.endTag(null, "hierarchy");
            xml.endDocument();
            result.putString("tree_base64", Base64.encodeToString(buffer.toString().getBytes(StandardCharsets.UTF_8), Base64.NO_WRAP));
            finish(Activity.RESULT_OK, result);
        } catch (Exception error) {
            result.putString("error_type", error.getClass().getSimpleName());
            finish(Activity.RESULT_CANCELED, result);
        }
    }

    private static String text(CharSequence value) { return value == null ? "" : value.toString(); }

    private void writeNode(XmlSerializer xml, AccessibilityNodeInfo node, int depth) throws Exception {
        if (depth > 80 || ++count > 3000) throw new IllegalStateException("Hierarchy exceeds QA bounds");
        Rect box = new Rect();
        node.getBoundsInScreen(box);
        xml.startTag(null, "node");
        xml.attribute(null, "text", node.isPassword() ? "" : text(node.getText()));
        xml.attribute(null, "content-desc", text(node.getContentDescription()));
        xml.attribute(null, "resource-id", text(node.getViewIdResourceName()));
        xml.attribute(null, "class", text(node.getClassName()));
        xml.attribute(null, "package", text(node.getPackageName()));
        xml.attribute(null, "bounds", "[" + box.left + "," + box.top + "][" + box.right + "," + box.bottom + "]");
        xml.attribute(null, "clickable", Boolean.toString(node.isClickable()));
        xml.attribute(null, "enabled", Boolean.toString(node.isEnabled()));
        xml.attribute(null, "selected", Boolean.toString(node.isSelected()));
        xml.attribute(null, "password", Boolean.toString(node.isPassword()));
        for (int i = 0; i < node.getChildCount(); i++) {
            AccessibilityNodeInfo child = node.getChild(i);
            if (child != null) writeNode(xml, child, depth + 1);
        }
        xml.endTag(null, "node");
    }
}
