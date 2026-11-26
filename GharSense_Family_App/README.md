# GharSense — Family Household Management & Time-Series Forecasting

A family-oriented household planner built with HTML, CSS, JavaScript modules, Firebase Authentication and Cloud Firestore.

## Included features
- Email/password sign-in and account creation
- Forgot-password email using Firebase Authentication
- First-time family setup (household name, member count and monthly budget)
- Shared household inventory with categories, quantities, units, minimum stock and expiry dates
- Purchase and consumption records that update stock
- Family expense records and monthly budget summary
- Low-stock and expiry insights
- Forecast Studio: Moving Average, Simple Exponential Smoothing, Holt, additive Holt-Winters and linear regression
- Chronological holdout evaluation with MAE, RMSE and MAPE
- Responsive family-oriented sage/cream interface

## Important: one-time Firebase setup

Authentication and cloud saving need your own Firebase project. This ZIP does not contain a shared account or database.

### 1. Create a Firebase project
1. Open https://console.firebase.google.com/ and sign in with your Google account.
2. Select **Add project** and create a project (for example, `gharsense-family`).
3. In Project Overview, choose the Web app icon `</>` and register the app as `GharSense`.
4. Copy the Firebase configuration object shown after registering.

### 2. Enable email/password sign-in
1. In Firebase Console, open **Build → Authentication → Get started**.
2. Open **Sign-in method**.
3. Enable **Email/Password**, then save.

### 3. Create the Firestore database
1. Open **Build → Firestore Database → Create database**.
2. Choose production mode.
3. Select a database region close to your users (for example, `asia-south1` if available).

### 4. Add your Firebase configuration
1. Open `app.js` in a code editor.
2. Find `const firebaseConfig = { ... }`.
3. Replace every `PASTE_...` value with the matching value from your Firebase web app settings.
4. Save the file. Do not share your Firebase config in public screenshots if you can avoid it. Firebase web config is not a server password; security comes from Authentication and Firestore Rules.

### 5. Set Firestore security rules
In Firebase Console → Firestore Database → Rules, replace the rules with the following and click **Publish**:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function signedIn() {
      return request.auth != null;
    }
    function isHouseholdMember(householdId) {
      return signedIn()
        && exists(/databases/$(database)/documents/users/$(request.auth.uid))
        && get(/databases/$(database)/documents/users/$(request.auth.uid)).data.householdId == householdId;
    }

    match /users/{userId} {
      allow read, write: if signedIn() && request.auth.uid == userId;
    }

    match /households/{householdId} {
      allow create: if signedIn()
        && request.resource.data.ownerId == request.auth.uid;
      allow read, update: if isHouseholdMember(householdId);
      allow delete: if signedIn()
        && resource.data.ownerId == request.auth.uid;

      match /{subcollection}/{documentId} {
        allow read, create, update, delete: if isHouseholdMember(householdId)
          && subcollection in ['items', 'activities', 'expenses'];
      }
    }
  }
}
```

**Note:** The current version creates a private family space for the account that sets it up. The family member count is a household profile field; individual invitation/join-by-code flows are not included in this first build. Do not share a login password. A future version can add verified invitations and individual member roles.

### 6. Run the website
Because this project uses JavaScript modules, run it through a local web server (not by double-clicking `index.html`).

**Option A — Visual Studio Code**
1. Extract the ZIP.
2. Open the extracted `GharSense_Family_App` folder in VS Code.
3. Install the **Live Server** extension.
4. Right-click `index.html` → **Open with Live Server**.
5. The website opens in your browser.

**Option B — Python**
1. Install Python if it is not already installed.
2. Open Command Prompt in the extracted project folder.
3. Run:
   `python -m http.server 5500`
4. Visit `http://localhost:5500`.

### 7. Test the app
1. Create an account with an email address you can access.
2. Complete the family setup.
3. Add an item (e.g. rice, unit kg, current quantity 5, minimum 1).
4. Record a purchase and/or usage on dated entries.
5. Open Forecast Studio, choose the item and run a method.
6. Add an expense to see the family spending summary.
7. Sign out and sign in again to verify that data remains saved.

## Forecasting notes for the course project
- The app aggregates recorded usage into a daily series; dates without a usage entry are currently treated as zero recorded usage. Make sure usage is logged consistently.
- Moving Average, SES, Holt, Holt-Winters and linear regression are implemented as transparent JavaScript educational forecasting methods.
- Evaluation uses a chronological holdout of the most recent observations and calculates MAE, RMSE and MAPE (MAPE excludes zero actual values).
- This is a browser-side learning implementation, not a substitute for validated statistical packages such as Python `statsmodels`. ARIMA/SARIMA, ADF tests, ACF/PACF, Random Forest/XGBoost, Prophet and trained neural networks are not included in this build.
- For stronger academic results, collect a regular daily usage dataset and compare models on the same test window. Do not interpret an estimate as a guaranteed run-out date.

## Project files
- `index.html` — app structure and forms
- `styles.css` — responsive visual design
- `app.js` — authentication, Firestore operations, inventory, expenses and forecasting logic

## Troubleshooting
- **“Firebase is not configured yet”**: update the Firebase config object in `app.js`.
- **`auth/operation-not-allowed`**: enable Email/Password under Firebase Authentication → Sign-in method.
- **Permission denied**: publish the Firestore rules above and sign in again.
- **Page is blank / module error**: use Live Server or `python -m http.server`; do not open the HTML file directly.
- **Reset email not received**: check spam and verify the email address is correct.
