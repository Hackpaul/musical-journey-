# Share one lesson number between Windows and Linux

Sync is optional. Without setup, practice stays local. The app sends only the highest lesson number passed with at least 80% pitch accuracy to Firestore. Firebase Authentication separately handles sign-in and session information. Your scores, MIDI settings and practice history stay in the browser. The number is the course position from 1 to 400, so passing lesson 42 on one system lets the other open lesson 43. Skipping ahead and passing lesson 80 advances the shared number to 80.

## Use the configured piano project

The project ID and public web API key are already filled in. If you have the piano account, skip to [Once on each OS](#once-on-each-os). The database rules allow only the registered owner to sync. Never commit passwords, refresh tokens or service account files.

## Optional setup for a different project

1. Open the [Firebase console](https://console.firebase.google.com/) and create a **new, dedicated project**. Keep the free Spark plan. Analytics is optional and unnecessary. Leave billing off.
2. In **Project settings → General**, register a Web app using the **</>** icon. Skip Hosting. Copy the **projectId** and **apiKey** values from the web configuration. You do not need to install the SDK or paste any scripts.
3. In **Authentication → Sign-in method**, enable **Email/Password**. Under **Users**, add one user with your email and a new, unique password. Copy its **User UID**. This password belongs to your new Firebase user. Never enter your Google account password in the piano app.
4. In **Firestore Database**, create the **(default)** database in Standard edition and production mode. Pick a nearby location. Leave expiration policies off.
5. Open [firestore.rules](firestore.rules) beside this guide. Replace REPLACE_WITH_YOUR_USER_UID with that user UID, keeping the quotes. In Firestore → Rules, replace the default rules in this dedicated project with the edited contents and publish. This permits just your user to read and advance one integer. Never use public test rules or overwrite another app's rules.

## Once on each OS

1. Start the updated piano app. In **Course**, export a local backup first. Open **Level sync**.
2. Enter your piano email and password. If you set up your own project, expand **Firebase project settings** and replace the defaults with its project ID and web API key on both systems. Press **Connect**. Never enter a service account key. The app keeps a refresh token in this browser profile so use only a trusted profile. The password is cleared after sign-in.
3. Wait for **Connected** or **Synced** before rebooting. After a pass, check **Course → Level sync**. On the other OS, launch the app online. It advances to the next lesson if behind. **Open lesson** jumps to the shared position manually. Lesson 400 stays on 400. Checkmarks and completion counts reflect local passes only.
4. To verify, check Firestore → Data → piano → your UID after the first pass. The only application field should be lastCompletedLevel. Opening lessons, previewing or failing does not advance it.

## Offline and recovery

Practise offline as usual. Pending passes are recovered from local progress on the next launch or reconnect. **Sync now** retries immediately. Allow a few seconds online before switching operating systems. A later pass always wins over an older one. Importing a local backup with a higher passed lesson also advances the cloud number. A lower backup cannot reset it.

For a blocked sync, check the project ID, user UID and published rules. Disconnect and reconnect after a password change. **Disconnect** removes the local session while retaining local practice data and the online number. It does not erase cloud data or revoke other sessions. If you lose access to a device, revoke access in Firebase. Keep exported backups before clearing browser data or reinstalling. Free hosting is not a permanent backup.

[Firebase Authentication REST](https://firebase.google.com/docs/reference/rest/auth) · [Firestore REST](https://firebase.google.com/docs/firestore/use-rest-api) · [Rules for fields](https://firebase.google.com/docs/firestore/security/rules-fields)
