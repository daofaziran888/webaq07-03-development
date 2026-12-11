from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
    ctx=b.new_context()
    pg=ctx.new_page()
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://127.0.0.1:5173/publish-board", wait_until="networkidle")
    pg.wait_for_selector("[data-testid=issue-original-90]")
    pg.click("[data-testid=issue-original-90]")
    pg.wait_for_selector("[data-testid=timeline-B1]")
    # advance a bit: register review + 60 + scope
    pg.click("[data-testid=register-review]"); pg.wait_for_selector("[data-testid=review-record]")
    pg.click("[data-testid=save-draft-60]"); pg.wait_for_selector("[data-testid=stat-RPT-SYN-60]")
    pg.click("[data-testid=confirm-scope]"); pg.wait_for_selector("[data-testid=corrected-scope-text]")
    print("before reset bulletins:", pg.locator("[data-testid^=timeline-B]").count())
    pg.click("[data-testid=reset-scenario]")
    pg.wait_for_selector("[data-testid=issue-original-90]", timeout=10000)
    pg.wait_for_timeout(500)
    print("after reset timeline cards:", pg.locator("[data-testid^=timeline-B]").count())
    print("issue btn visible:", pg.is_visible("[data-testid=issue-original-90]"))
    print("message:", pg.inner_text("[data-testid=pb-message]")[:60])
    # generic report module still has seeded 90 row after reset
    pg.goto("http://127.0.0.1:5173/report", wait_until="networkidle")
    pg.wait_for_selector("[data-module=report]")
    print("RPT-SYN-90 row:", pg.locator("tr", has_text="RPT-SYN-90").count(), "RPT-SYN-60 row:", pg.locator("tr", has_text="RPT-SYN-60").count())
    # school page fresh seed shows empty bulletin state
    pg.goto("http://127.0.0.1:5173/school?paper=EDITION-01", wait_until="networkidle")
    pg.wait_for_selector("[data-testid=no-bulletin]")
    print("school empty state after reset: OK")
    b.close()
print("pageerrors:", errs or "none")
