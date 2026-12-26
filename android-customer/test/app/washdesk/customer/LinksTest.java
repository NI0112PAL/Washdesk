package app.washdesk.customer;

import java.util.Objects;

/** Plain-JVM checks for Links, run by build.mjs before packaging. */
public final class LinksTest {
    private static final String HOST = "shop.example.com";
    private static int failed = 0;
    private static int count = 0;

    private static void eq(String what, Object expected, Object actual) {
        count++;
        if (!Objects.equals(expected, actual)) {
            failed++;
            System.err.println("FAIL " + what + ": expected " + expected + ", got " + actual);
        }
    }

    private static void where(Links.Where expected, String url) {
        eq(String.valueOf(url), expected, Links.classify(url, HOST));
    }

    public static void main(String[] args) {
        where(Links.Where.IN_APP, "https://shop.example.com/order/demo");
        where(Links.Where.IN_APP, "https://shop.example.com/order/spark-clean-a1b2c3/?x=1#orders");
        where(Links.Where.IN_APP, "https://SHOP.example.com:443/track/demo/1001");

        // Staff pages, other hosts and look-alikes never load inside the app.
        where(Links.Where.EXTERNAL, "https://shop.example.com/login");
        where(Links.Where.EXTERNAL, "https://shop.example.com/order/demo/../../login");
        where(Links.Where.EXTERNAL, "http://shop.example.com/order/demo");
        where(Links.Where.EXTERNAL, "https://shop.example.com:8443/order/demo");
        where(Links.Where.EXTERNAL, "https://shop.example.com.evil.com/order/demo");
        where(Links.Where.EXTERNAL, "https://shop.example.com@evil.com/order/demo");
        where(Links.Where.EXTERNAL, "https://evil.com\\@shop.example.com/order/demo");

        where(Links.Where.EXTERNAL, "https://wa.me/919876543210?text=Hello%20Shop%20(2%20%C3%97%20Shirt)");
        where(Links.Where.EXTERNAL, "tel:+919876543210");
        where(Links.Where.EXTERNAL, "upi://pay?pa=shop%40upi&pn=Shop%20One&am=250&cu=INR");
        where(Links.Where.BLOCK, "javascript:alert(1)");
        where(Links.Where.BLOCK, "intent://x#Intent;scheme=file;end");
        where(Links.Where.BLOCK, "file:///data/data/app.washdesk.customer/x");
        where(Links.Where.BLOCK, "content://x/y");
        where(Links.Where.BLOCK, "");
        where(Links.Where.BLOCK, null);

        eq("code", "/order/spark-clean-a1b2c3", Links.fromInput("  Spark-Clean-a1b2c3 "));
        eq("link", "/order/demo", Links.fromInput("https://shop.example.com/order/demo"));
        eq("link without scheme", "/order/demo", Links.fromInput("shop.example.com/order/demo/"));
        eq("whatsapp message", "/track/demo/Ab_9-x", Links.fromInput("Hi! Track here:\nhttps://shop.example.com/track/demo/Ab_9-x\nThanks"));
        eq("words", null, Links.fromInput("my laundry shop"));
        eq("empty", null, Links.fromInput("   "));
        eq("null", null, Links.fromInput(null));

        eq("order slug", "demo", Links.slug("/order/demo"));
        eq("track slug", "demo", Links.slug("/track/demo/1001"));
        eq("no slug", null, Links.slug("/login"));

        if (failed > 0) {
            System.err.println(failed + " of " + count + " link checks failed");
            System.exit(1);
        }
        System.out.println(count + " link checks passed");
    }
}
