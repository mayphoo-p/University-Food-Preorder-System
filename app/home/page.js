
import Link from "next/link";

const cars = [
  {
    name: "Porsche 911 Carrera",
    category: "SPORTS CAR",
    price: "฿8,500",
    image:
      "https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=900",
  },
  {
    name: "Mercedes-Benz S-Class",
    category: "LUXURY SEDAN",
    price: "฿6,500",
    image:
      "https://images.unsplash.com/photo-1618843479313-40f8afb4b4d8?w=900",
  },
  {
    name: "BMW M4 Competition",
    category: "SPORTS COUPE",
    price: "฿7,000",
    image:
      "https://images.unsplash.com/photo-1555215695-3004980ad54e?w=900",
  },
];

export default function Home() {
  return (
    <main>
      {/* NAVBAR */}
      <nav className="navbar">
        <Link href="/" className="logo">
          LUXE<span>RENTAL.</span>
        </Link>

        <div className="nav-links">
          <Link href="/">Home</Link>
          <Link href="/cars">Our Cars</Link>
          <Link href="/about">About</Link>
          <Link href="/contact">Contact</Link>
        </div>

        <div className="nav-buttons">
          <Link href="/login" className="login-btn">
            Login
          </Link>
          <Link href="/register" className="register-btn">
            Get Started
          </Link>
        </div>
      </nav>

      {/* HERO SECTION */}
      <section className="hero">
        <div className="hero-content">
          <p className="subtitle">
            PREMIUM CAR RENTAL SERVICE
          </p>

          <h1>
            DRIVE YOUR
            <br />
            <span>DREAM.</span>
          </h1>

          <p className="description">
            Experience luxury and freedom with our premium
            car rental collection. Your perfect journey
            starts here.
          </p>

          <div className="hero-buttons">
            <Link href="/cars" className="gold-btn">
              Explore Our Cars →
            </Link>

            <Link href="/about" className="outline-btn">
              Learn More
            </Link>
          </div>

          <div className="hero-stats">
            <div>
              <h3>50+</h3>
              <p>Premium Cars</p>
            </div>

            <div>
              <h3>24/7</h3>
              <p>Customer Support</p>
            </div>

            <div>
              <h3>100%</h3>
              <p>Customer Focus</p>
            </div>
          </div>
        </div>

        <div className="hero-image">
          <div className="image-overlay"></div>

          <div className="image-label">
            <span>01 / PREMIUM COLLECTION</span>
            <h2>Luxury Redefined.</h2>
          </div>
        </div>
      </section>

      {/* FEATURES */}
      <section className="features">
        <div>
          <span>01</span>
          <h3>Premium Vehicles</h3>
          <p>
            Choose from our carefully selected premium cars.
          </p>
        </div>

        <div>
          <span>02</span>
          <h3>Easy Booking</h3>
          <p>
            Book your preferred car in just a few steps.
          </p>
        </div>

        <div>
          <span>03</span>
          <h3>Reliable Service</h3>
          <p>
            Enjoy a smooth and comfortable journey.
          </p>
        </div>
      </section>

      {/* CARS SECTION */}
      <section className="cars-section" id="cars">
        <div className="section-heading">
          <p className="subtitle">OUR COLLECTION</p>
          <h2>
            Choose Your <span>Perfect Drive</span>
          </h2>
          <p>Discover our premium collection of rental cars.</p>
        </div>

        <div className="car-grid">
          {cars.map((car, index) => (
            <div className="car-card" key={index}>
              <div className="car-image">
                <img src={car.image} alt={car.name} />
                <span className="car-category">
                  {car.category}
                </span>
              </div>

              <div className="car-info">
                <h3>{car.name}</h3>

                <div className="car-bottom">
                  <p>
                    <strong>{car.price}</strong> / day
                  </p>

                  <Link href="/cars" className="book-btn">
                    View Car →
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="view-all">
          <Link href="/cars" className="outline-btn">
            View All Cars →
          </Link>
        </div>
      </section>

      {/* CTA */}
      <section className="cta">
        <p className="subtitle">YOUR JOURNEY STARTS HERE</p>
        <h2>
          Ready to Experience <span>Luxury?</span>
        </h2>
        <p>
          Find your perfect car and enjoy the journey.
        </p>

        <Link href="/cars" className="gold-btn">
          Book Your Car Now →
        </Link>
      </section>

      {/* FOOTER */}
      <footer className="footer">
        <div className="footer-content">
          <div>
            <Link href="/" className="logo">
              LUXE<span>RENTAL.</span>
            </Link>

            <p>
              Premium car rental service for
              unforgettable journeys.
            </p>
          </div>

          <div>
            <h4>Quick Links</h4>
            <Link href="/">Home</Link>
            <Link href="/cars">Our Cars</Link>
            <Link href="/about">About</Link>
          </div>

          <div>
            <h4>Contact</h4>
            <p>Email: info@luxerental.com</p>
            <p>Phone: +66 000 000 000</p>
          </div>
        </div>

        <div className="copyright">
          © 2026 LUXE RENTAL. All Rights Reserved.
        </div>
      </footer>
    </main>
  );
}
