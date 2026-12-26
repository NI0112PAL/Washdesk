package app.washdesk.customer;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Link rules, kept free of Android classes so they can be tested on a plain JVM (see test/LinksTest). */
final class Links {
    enum Where { IN_APP, EXTERNAL, BLOCK }

    private static final String SEG = "[A-Za-z0-9_-]{1,80}";
    private static final Pattern CUSTOMER_PATH = Pattern.compile("^/(?:order/(" + SEG + ")|track/(" + SEG + ")/" + SEG + ")/?$");
    private static final Pattern TRACK_IN_TEXT = Pattern.compile("/track/" + SEG + "/" + SEG);
    private static final Pattern ORDER_IN_TEXT = Pattern.compile("/order/" + SEG);
    private static final Pattern CODE = Pattern.compile("^" + SEG + "$");
    private static final Set<String> EXTERNAL_SCHEMES =
            new HashSet<>(Arrays.asList("https", "http", "tel", "mailto", "sms", "smsto", "whatsapp", "upi", "geo"));

    private Links() {}

    /** Only the shop's order and tracking pages stay inside the app; known schemes go to other apps; the rest is dropped. */
    static Where classify(String url, String host) {
        if (url == null) return Where.BLOCK;
        if (customerPath(url, host) != null) return Where.IN_APP;
        int colon = url.indexOf(':');
        String scheme = colon > 0 ? url.substring(0, colon).toLowerCase(Locale.ROOT) : "";
        return EXTERNAL_SCHEMES.contains(scheme) ? Where.EXTERNAL : Where.BLOCK;
    }

    /** Path of an https order/tracking page on our own site, or null for anything else. */
    static String customerPath(String url, String host) {
        if (url == null) return null;
        try {
            URI u = new URI(url);
            if (!"https".equalsIgnoreCase(u.getScheme()) || !host.equalsIgnoreCase(u.getHost())) return null;
            if (u.getRawUserInfo() != null || (u.getPort() != -1 && u.getPort() != 443)) return null;
            String path = u.getRawPath();
            return path != null && CUSTOMER_PATH.matcher(path).matches() ? path : null;
        } catch (URISyntaxException e) {
            return null;
        }
    }

    /** Shop slug of an order or tracking path, or null. */
    static String slug(String path) {
        if (path == null) return null;
        Matcher m = CUSTOMER_PATH.matcher(path);
        if (!m.matches()) return null;
        return m.group(1) != null ? m.group(1) : m.group(2);
    }

    static boolean isTracking(String path) {
        return path != null && path.startsWith("/track/");
    }

    /**
     * What the customer typed or pasted: a link, a whole WhatsApp message containing one, or just the shop code.
     * Returns a path on our own site (the pasted host is never used), or null.
     */
    static String fromInput(String text) {
        if (text == null) return null;
        String s = text.trim();
        Matcher m = TRACK_IN_TEXT.matcher(s);
        if (m.find()) return m.group();
        m = ORDER_IN_TEXT.matcher(s);
        if (m.find()) return m.group();
        return CODE.matcher(s).matches() ? "/order/" + s.toLowerCase(Locale.ROOT) : null; // slugs are lower case
    }
}
