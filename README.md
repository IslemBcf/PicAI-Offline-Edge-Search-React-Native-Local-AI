# PicAI - AI Image Finder & Memory Unlocker 🔍📱

PicAI is an advanced, privacy-first photo gallery search application built with React Native and Expo. It has evolved through two major architectural phases, demonstrating expertise in both **Cloud AI Infrastructure** and **On-Device Edge AI**.

---

## 📱 Version 2: Fully Offline Edge AI Search (Current)
The latest iteration of PicAI was rebuilt from the ground up to be 100% offline and privacy-first. It leverages on-device machine learning to index and semantically search your personal photo gallery using natural language—without ever sending your private photos to a cloud server.

### ✨ V2 Key Features
- **Semantic Vector Search:** Search for images using natural language (e.g., "a dog on the beach", "my processor"). 
- **100% Offline & Private:** Employs PyTorch's **ExecuTorch** to run `CLIP ViT-B/32` models entirely on-device. No backend APIs, no cloud cost, and no privacy compromises.
- **Local HNSW Indexing:** High-performance Approximate Nearest Neighbor (ANN) search running locally on the mobile device.
- **OCR Text Matching:** Automatically extracts text from images, allowing you to search for photos containing specific printed words.

### 📸 V2 Screenshots (Local Edge AI)
<div style="display: flex; flex-direction: row; gap: 10px; overflow-x: auto;">
  <img src="./assets/screenshots/1.png" width="250" alt="V2 Screenshot 1" />
  <img src="./assets/screenshots/2.png" width="250" alt="V2 Screenshot 2" />
  <img src="./assets/screenshots/3.png" width="250" alt="V2 Screenshot 3" />
</div>

---

## ☁️ Version 1: Cloud-Based "Memory Unlocker"
The original version of PicAI was a cloud-connected powerhouse that utilized Google's Gemini AI and Supabase to not only search photos but actively "unlock new memories" by analyzing image contexts and generating rich metadata.

### ✨ V1 Key Features
- **Cloud Vector Database:** Utilized **Supabase** with the `pgvector` extension for storing and querying photo embeddings.
- **Google Gemini API:** Leveraged Gemini embeddings and multimodal capabilities to deeply analyze photos and provide intelligent search results.
- **Memory Unlocker:** An AI-driven feature that surfaced forgotten photos and generated nostalgic context around your camera roll.

### 📸 V1 Screenshots (Cloud AI & Memories)
<div style="display: flex; flex-direction: row; gap: 10px; overflow-x: auto;">
  <img src="./assets/screenshots/1_Mem.png" width="250" alt="V1 Screenshot 1" />
  <img src="./assets/screenshots/2_Mem.png" width="250" alt="V1 Screenshot 2" />
  <img src="./assets/screenshots/3_Mem.png" width="250" alt="V1 Screenshot 3" />
</div>

---

## 🚀 Technology Stack
- **Frontend:** React Native, Expo, TypeScript
- **Edge AI (V2):** `react-native-executorch` (ExecuTorch), Local CLIP ViT-B/32, Local HNSW Indexing
- **Cloud AI (V1):** Supabase (PostgreSQL + pgvector), Google Gemini API
- **Utilities:** Expo Media Library, Async Storage

## 💻 Getting Started
1. Install dependencies: `npm install`
2. Start the Metro bundler: `npx expo start`
3. Run on device: `npx expo run:android` or `npx expo run:ios`
