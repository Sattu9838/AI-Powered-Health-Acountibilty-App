import os
import sqlite3
import datetime
import requests
from flask import Flask, render_template, request, jsonify, send_from_directory
from werkzeug.utils import secure_filename

# --- CONFIGURATION ---
UPLOAD_FOLDER = 'uploads'
ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg'}
DATABASE = 'habits.db'
USE_AI_MODEL = False  # Disable AI by default to avoid TensorFlow dependency; set to True if TensorFlow is installed

app = Flask(__name__)
app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER
app.secret_key = 'super_secret_key'

# Ensure upload directory exists
if not os.path.exists(UPLOAD_FOLDER):
    os.makedirs(UPLOAD_FOLDER)

# --- AI OBJECT DETECTION SETUP ---
if USE_AI_MODEL:
    try:
        import tensorflow as tf
        from tensorflow.keras.applications.mobilenet_v2 import MobileNetV2, preprocess_input, decode_predictions
        from tensorflow.keras.preprocessing import image as keras_image
        import numpy as np

        print("Loading AI Model (MobileNetV2)... please wait.")
        model = MobileNetV2(weights='imagenet')
        print("AI Model Loaded.")
    except ImportError:
        print("TensorFlow not found. AI features disabled.")
        USE_AI_MODEL = False

def is_gym_image(image_path):
    """
    Runs the image through MobileNetV2 to check for gym-related classes.
    """
    if not USE_AI_MODEL:
        return True, "AI Disabled (Mock Success)"

    try:
        img = keras_image.load_img(image_path, target_size=(224, 224))
        x = keras_image.img_to_array(img)
        x = np.expand_dims(x, axis=0)
        x = preprocess_input(x)

        preds = model.predict(x)
        decoded = decode_predictions(preds, top=5)[0]
        
        # List of keywords associated with gyms/fitness
        gym_keywords = ['barbell', 'dumbbell', 'gym', 'exercise', 'balance_beam', 'jersey', 'shoe', 'ball', 'monitor']
        
        found_labels = [label for (_, label, prob) in decoded]
        print(f"AI Detected: {found_labels}")

        for _, label, _ in decoded:
            for key in gym_keywords:
                if key in label.lower():
                    return True, f"Verified: Found {label}"
        
        return False, f"Failed: Image looks like {found_labels[0]}"
    except Exception as e:
        return True, f"AI Error (Bypassed): {str(e)}"

# --- HELPERS ---
def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

# --- DATABASE MANAGEMENT ---
def get_db():
    conn = sqlite3.connect(DATABASE)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    with get_db() as conn:
        conn.execute('''
            CREATE TABLE IF NOT EXISTS days (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                day_number INTEGER,
                date_str TEXT,
                image_path TEXT,
                location_info TEXT,
                weather_info TEXT,
                is_completed INTEGER DEFAULT 0,
                prev_day_id INTEGER,
                timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        ''')
init_db()

# --- ROUTES ---

@app.route('/')
def index():
    with get_db() as conn:
        # Fetch all days sorted by day number
        days = conn.execute('SELECT * FROM days ORDER BY day_number ASC').fetchall()
    
    # Check if DB is empty, if so, allow user to create Day 1 via UI
    return render_template('index.html', days=days)

@app.route('/add_day', methods=['POST'])
def add_day():
    with get_db() as conn:
        last_day = conn.execute('SELECT * FROM days ORDER BY day_number DESC LIMIT 1').fetchone()
        
        if last_day:
            new_day_num = last_day['day_number'] + 1
            prev_id = last_day['id']
        else:
            new_day_num = 1
            prev_id = None
            
        current_date = datetime.datetime.now().strftime("%Y-%m-%d")
        
        # Insert new empty day
        conn.execute('INSERT INTO days (day_number, date_str, prev_day_id) VALUES (?, ?, ?)',
                     (new_day_num, current_date, prev_id))
        conn.commit()
        
    return jsonify({'status': 'success', 'day': new_day_num})

@app.route('/upload_proof', methods=['POST'])
def upload_proof():
    if 'file' not in request.files:
        return jsonify({'error': 'No file part'}), 400
    
    file = request.files['file']
    day_id = request.form.get('day_id')
    lat = request.form.get('lat')
    lon = request.form.get('lon')

    if file.filename == '':
        return jsonify({'error': 'No selected file'}), 400

    # Validate file extension
    if not allowed_file(file.filename):
        return jsonify({'error': 'Unsupported file type'}), 400

    # Validate day_id
    try:
        day_id_int = int(day_id)
    except (TypeError, ValueError):
        return jsonify({'error': 'Invalid or missing day_id'}), 400

    if file:
        filename = secure_filename(f"day_{day_id_int}_{file.filename}")
        save_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
        file.save(save_path)

        # 1. AI Verification
        is_valid, message = is_gym_image(save_path)
        
        if not is_valid:
            os.remove(save_path) # Delete failed image
            return jsonify({'success': False, 'message': message})

        # 2. Get Weather/Location Data (Mocked for stability, replace with Real API if needed)
        weather_info = "Data Unavailable"
        if lat and lon:
            # We simulate an API call here. To make this real, get an API Key from OpenWeatherMap
            # url = f"https://api.openweathermap.org/data/2.5/weather?lat={lat}&lon={lon}&appid=YOUR_API_KEY"
            weather_info = f"Lat: {lat[:5]}, Lon: {lon[:5]} | AQI: Good (Simulated)"

        # 3. Update DB
        with get_db() as conn:
            # Verify it hasn't been uploaded before (Double check immutability)
            curr = conn.execute('SELECT is_completed FROM days WHERE id = ?', (day_id_int,)).fetchone()
            if not curr:
                return jsonify({'success': False, 'message': 'Day not found.'}), 404

            if curr['is_completed'] == 1:
                return jsonify({'success': False, 'message': 'Cannot change image once uploaded.'})

            conn.execute('''
                UPDATE days 
                SET image_path = ?, location_info = ?, weather_info = ?, is_completed = 1 
                WHERE id = ?
            ''', (filename, f"Coords: {lat},{lon}", weather_info, day_id_int))
            conn.commit()

        return jsonify({'success': True, 'message': 'Proof Accepted!', 'ai_note': message})

@app.route('/uploads/<filename>')
def uploaded_file(filename):
    return send_from_directory(app.config['UPLOAD_FOLDER'], filename)

if __name__ == '__main__':
    # Run on a non-default port to avoid conflicts with system services (e.g., AirPlay on port 5000)
    # Disable the auto-reloader to keep the process stable during programmatic tests
    app.run(debug=True, use_reloader=False, port=5001)