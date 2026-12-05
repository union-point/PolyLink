# Manual application checks

Use these scenarios to check the running application with real HTTP services. Follow the [project quickstart](../README.md#run-the-real-application) first; it covers configuration, migrations, startup and registry eligibility. Use disposable accounts and data for destructive checks. Registration accepts addresses from any domain, but each user must match the appropriate graduate or lecturer registry entry. Mailpit captures local verification emails.

Use separate browser profiles for different accounts: tabs in one profile share a session. Keep `localhost` consistent for the frontend and backend. For automated checks and disposable test infrastructure, see [automated tests](../README.md#automated-tests).

## Registration and messaging

1. Register two eligible accounts in separate browser profiles. Complete each academic enrollment form, enter the verification code from Mailpit, and re-enter the password to finish automatic key setup. No recovery key is shown to users. See [registry enrollment](registry_enrollment.md).
2. Search for the second user, open a direct conversation, exchange messages and verify each user can read them. Close the recipient's browser, send another message, then reopen it and check the message appears.
3. Reload and navigate between pages in the same profile. With a valid session and secure browser storage, the conversation should remain readable. Log in from a clean profile and verify accessible history is available without another participant being online.
4. Create a group and exchange text and images. Add or remove a participant and verify access respects their membership interval. See [group behavior](messenger/m6.md#browser-and-api-behavior).

## Account and profile

1. Edit a profile headline, education, certificate and image; reload and verify the saved changes. See [profile operations](profile_implementation.md).
2. Change the account password in Settings. Confirm the current session can read existing history, the other session is revoked, and the new password works in a clean profile.
3. Export your data and check that accessible authored messages and images are included without encryption keys. Test deactivation or deletion only with disposable accounts. See [settings and lifecycle](settings_backend.md).

## Forum and announcements

1. With two admitted accounts, create a forum topic, reply and like a reply. Edit the same content in two tabs and verify the stale save preserves the draft. Check that only permitted users can edit or delete content. See [forum operations](forum_implementation.md).
2. Publish an announcement and comment from the other account. Verify the author receives comment activity, the comment preference controls delivery, and email can be disabled separately. Delete the announcement and verify its saved link becomes unavailable. See [posts and notifications](posts_implementation.md).

For setup, OpenBao, mail and connectivity problems, consult [local troubleshooting](../tools/local/README.md) and the [OpenBao runbook](../infra/openbao/README.md).
