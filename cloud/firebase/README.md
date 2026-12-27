# Lakshya Print Hub — Firebase Setup (Auth + Firestore Zero-Knowledge Sync)

Yeh setup free Spark plan par chal jata hai aur Aadhaar/PAN jaise documents upload hone se **pehle aapke browser mein AES-GCM 256-bit encrypt** hote hain. Firestore ke 1 MiB document size limit ke liye large encrypted snapshots automatically 700 KB chunks mein store hote hain.

## 1-Baar Setup (Firebase Console)
1. https://console.firebase.google.com par naya project banayein (e.g. `lakshya-print-hub`).
2. **Authentication → Sign-in method** → **Email/Password** enable karein.
3. **Firestore Database → Create database** (Production mode chunein, `asia-south1` Mumbai recommended).
4. **Firestore → Rules** tab mein [firestore.rules](firestore.rules) paste karke **Publish** karein.
5. **Project Settings → General** se **Project ID** aur **Web API Key** copy karein.
6. Live app mein **Cloud Sync → Firebase (Auth + Firestore)** mein `Project ID` + `Web API Key` daal kar apna account banayein / login karein!
