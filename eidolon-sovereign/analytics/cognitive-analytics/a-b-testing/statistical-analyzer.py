"""
EIDOLON Sovereign - Statistical Analyzer
Provides statistical analysis for cognitive analytics and A/B testing.
"""

import math
from dataclasses import dataclass
from typing import List, Dict, Optional, Tuple
from enum import Enum
import statistics


class SignificanceLevel(Enum):
    """Statistical significance levels"""
    VERY_HIGH = 0.001   # 99.9% confidence
    HIGH = 0.01         # 99% confidence
    STANDARD = 0.05     # 95% confidence
    LOW = 0.1           # 90% confidence


@dataclass
class SampleStatistics:
    """Basic sample statistics"""
    count: int
    mean: float
    std_dev: float
    min_val: float
    max_val: float
    median: float
    
    @classmethod
    def from_samples(cls, samples: List[float]) -> 'SampleStatistics':
        if not samples:
            return cls(0, 0.0, 0.0, 0.0, 0.0, 0.0)
        
        return cls(
            count=len(samples),
            mean=statistics.mean(samples),
            std_dev=statistics.stdev(samples) if len(samples) > 1 else 0.0,
            min_val=min(samples),
            max_val=max(samples),
            median=statistics.median(samples)
        )


@dataclass
class ABTestResult:
    """Result of an A/B test statistical analysis"""
    control_stats: SampleStatistics
    treatment_stats: SampleStatistics
    z_score: float
    p_value: float
    confidence_interval: Tuple[float, float]
    is_significant: bool
    required_sample_size: int
    power: float
    effect_size: float
    uplift: float


@dataclass
class BiometricAnalysis:
    """Analysis of biometric data patterns"""
    hesitation_score: float
    velocity_stats: SampleStatistics
    stillness_ratio: float
    engagement_score: float
    cognitive_load_estimate: float


class StatisticalAnalyzer:
    """
    Provides statistical analysis for EIDOLON cognitive data.
    Includes A/B testing, biometric analysis, and pattern detection.
    """
    
    def __init__(self, significance_level: SignificanceLevel = SignificanceLevel.STANDARD):
        self.significance_level = significance_level
        self.alpha = significance_level.value
    
    # =========================================================================
    # Basic Statistics
    # =========================================================================
    
    def calculate_statistics(self, samples: List[float]) -> SampleStatistics:
        """Calculate basic statistics for a sample"""
        return SampleStatistics.from_samples(samples)
    
    def calculate_percentile(self, samples: List[float], percentile: float) -> float:
        """Calculate a specific percentile"""
        if not samples:
            return 0.0
        sorted_samples = sorted(samples)
        index = (len(sorted_samples) - 1) * (percentile / 100)
        lower = int(index)
        upper = lower + 1
        if upper >= len(sorted_samples):
            return sorted_samples[-1]
        weight = index - lower
        return sorted_samples[lower] * (1 - weight) + sorted_samples[upper] * weight
    
    # =========================================================================
    # A/B Testing
    # =========================================================================
    
    def analyze_ab_test(
        self,
        control_samples: List[float],
        treatment_samples: List[float],
        minimum_detectable_effect: float = 0.05
    ) -> ABTestResult:
        """
        Perform comprehensive A/B test analysis.
        
        Args:
            control_samples: Conversion data for control group (0/1 or continuous)
            treatment_samples: Conversion data for treatment group
            minimum_detectable_effect: Minimum effect size to detect (MDE)
        
        Returns:
            ABTestResult with all statistical measures
        """
        control_stats = SampleStatistics.from_samples(control_samples)
        treatment_stats = SampleStatistics.from_samples(treatment_samples)
        
        # Z-test for proportions or means
        z_score = self._calculate_z_score(control_stats, treatment_stats)
        p_value = self._calculate_p_value(z_score)
        
        # Confidence interval for difference
        ci = self._calculate_confidence_interval(control_stats, treatment_stats)
        
        # Effect size (Cohen's d)
        effect_size = self._calculate_effect_size(control_stats, treatment_stats)
        
        # Power analysis
        power = self._calculate_power(
            control_stats.count, 
            treatment_stats.count,
            effect_size
        )
        
        # Required sample size for MDE
        required_sample = self._calculate_required_sample_size(
            control_stats.mean,
            minimum_detectable_effect,
            control_stats.std_dev
        )
        
        # Calculate uplift
        uplift = 0.0
        if control_stats.mean > 0:
            uplift = (treatment_stats.mean - control_stats.mean) / control_stats.mean
        
        return ABTestResult(
            control_stats=control_stats,
            treatment_stats=treatment_stats,
            z_score=z_score,
            p_value=p_value,
            confidence_interval=ci,
            is_significant=p_value < self.alpha,
            required_sample_size=required_sample,
            power=power,
            effect_size=effect_size,
            uplift=uplift
        )
    
    def _calculate_z_score(
        self, 
        control: SampleStatistics, 
        treatment: SampleStatistics
    ) -> float:
        """Calculate z-score for two-sample test"""
        if control.count == 0 or treatment.count == 0:
            return 0.0
        
        # Pooled standard error
        se = math.sqrt(
            (control.std_dev ** 2 / control.count) + 
            (treatment.std_dev ** 2 / treatment.count)
        )
        
        if se == 0:
            return 0.0
        
        return (treatment.mean - control.mean) / se
    
    def _calculate_p_value(self, z_score: float) -> float:
        """Calculate two-tailed p-value from z-score"""
        # Use approximation of normal CDF
        return 2 * (1 - self._normal_cdf(abs(z_score)))
    
    def _normal_cdf(self, x: float) -> float:
        """Approximate normal CDF using Abramowitz and Stegun"""
        t = 1 / (1 + 0.2316419 * abs(x))
        d = 0.3989423 * math.exp(-x * x / 2)
        p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))))
        return 1 - p if x > 0 else p
    
    def _calculate_confidence_interval(
        self, 
        control: SampleStatistics, 
        treatment: SampleStatistics
    ) -> Tuple[float, float]:
        """Calculate confidence interval for difference in means"""
        if control.count == 0 or treatment.count == 0:
            return (0.0, 0.0)
        
        # Z-value for confidence level
        z_values = {
            0.001: 3.291,
            0.01: 2.576,
            0.05: 1.96,
            0.1: 1.645
        }
        z = z_values.get(self.alpha, 1.96)
        
        diff = treatment.mean - control.mean
        se = math.sqrt(
            (control.std_dev ** 2 / control.count) + 
            (treatment.std_dev ** 2 / treatment.count)
        )
        
        margin = z * se
        return (diff - margin, diff + margin)
    
    def _calculate_effect_size(
        self, 
        control: SampleStatistics, 
        treatment: SampleStatistics
    ) -> float:
        """Calculate Cohen's d effect size"""
        pooled_std = math.sqrt(
            ((control.count - 1) * control.std_dev ** 2 + 
             (treatment.count - 1) * treatment.std_dev ** 2) /
            (control.count + treatment.count - 2)
        ) if (control.count + treatment.count) > 2 else 1.0
        
        if pooled_std == 0:
            return 0.0
        
        return (treatment.mean - control.mean) / pooled_std
    
    def _calculate_power(
        self, 
        n1: int, 
        n2: int, 
        effect_size: float
    ) -> float:
        """Calculate statistical power"""
        if n1 == 0 or n2 == 0:
            return 0.0
        
        # Approximate power calculation
        harmonic_n = 2 * n1 * n2 / (n1 + n2)
        ncp = effect_size * math.sqrt(harmonic_n / 2)  # Non-centrality parameter
        
        # Z-value for alpha
        z_alpha = {0.001: 3.291, 0.01: 2.576, 0.05: 1.96, 0.1: 1.645}[self.alpha]
        
        # Power = P(Z > z_alpha - ncp)
        power = 1 - self._normal_cdf(z_alpha - ncp)
        return min(max(power, 0.0), 1.0)
    
    def _calculate_required_sample_size(
        self, 
        baseline_rate: float, 
        mde: float, 
        std_dev: float
    ) -> int:
        """Calculate required sample size for given MDE"""
        if baseline_rate == 0 or mde == 0:
            return 0
        
        # Z-values
        z_alpha = {0.001: 3.291, 0.01: 2.576, 0.05: 1.96, 0.1: 1.645}[self.alpha]
        z_beta = 0.84  # 80% power
        
        # Effect size
        effect = baseline_rate * mde
        
        # Sample size formula
        n = 2 * ((z_alpha + z_beta) ** 2) * (std_dev ** 2) / (effect ** 2)
        
        return max(int(math.ceil(n)), 1)
    
    # =========================================================================
    # Biometric Analysis
    # =========================================================================
    
    def analyze_biometrics(
        self,
        velocity_samples: List[float],
        stillness_samples: List[float],
        hesitation_samples: List[float]
    ) -> BiometricAnalysis:
        """
        Analyze biometric data from cursor tracking.
        
        Args:
            velocity_samples: Cursor velocities (px/s)
            stillness_samples: Stillness durations (ms)
            hesitation_samples: Hesitation indices (0-1)
        
        Returns:
            BiometricAnalysis with computed metrics
        """
        velocity_stats = SampleStatistics.from_samples(velocity_samples)
        
        # Calculate hesitation score (higher = more hesitant)
        hesitation_score = statistics.mean(hesitation_samples) if hesitation_samples else 0.0
        
        # Calculate stillness ratio (portion of time still)
        total_time = sum(stillness_samples) if stillness_samples else 0
        stillness_threshold = 1200  # ms
        still_time = sum(s for s in stillness_samples if s >= stillness_threshold)
        stillness_ratio = still_time / total_time if total_time > 0 else 0.0
        
        # Engagement score (inverse of stillness, normalized)
        engagement_score = 1 - min(stillness_ratio, 1.0)
        
        # Cognitive load estimate
        # High hesitation + high velocity variance = high cognitive load
        velocity_variance = velocity_stats.std_dev / velocity_stats.mean if velocity_stats.mean > 0 else 0
        cognitive_load = (hesitation_score * 0.6 + min(velocity_variance, 1.0) * 0.4)
        
        return BiometricAnalysis(
            hesitation_score=hesitation_score,
            velocity_stats=velocity_stats,
            stillness_ratio=stillness_ratio,
            engagement_score=engagement_score,
            cognitive_load_estimate=cognitive_load
        )
    
    def detect_pattern_intent(
        self,
        stillness_durations: List[float],
        threshold: float = 1200
    ) -> Dict[str, float]:
        """
        Detect user intent based on stillness patterns.
        
        Returns probability distribution over intent types.
        """
        if not stillness_durations:
            return {'exploration': 1.0, 'focused': 0.0, 'confused': 0.0}
        
        # Classify stillness events
        short_pauses = sum(1 for d in stillness_durations if d < threshold)
        medium_pauses = sum(1 for d in stillness_durations if threshold <= d < threshold * 2)
        long_pauses = sum(1 for d in stillness_durations if d >= threshold * 2)
        
        total = len(stillness_durations)
        
        # Normalize to probabilities
        exploration = short_pauses / total  # Quick glances = exploring
        focused = medium_pauses / total     # Threshold-length pauses = focused
        confused = long_pauses / total      # Very long pauses = confused/stuck
        
        # Adjust based on variance
        variance = statistics.variance(stillness_durations) if len(stillness_durations) > 1 else 0
        high_variance = variance > (threshold ** 2)
        
        if high_variance:
            confused += 0.1
            exploration = max(0, exploration - 0.1)
        
        # Normalize
        total_prob = exploration + focused + confused
        if total_prob > 0:
            exploration /= total_prob
            focused /= total_prob
            confused /= total_prob
        
        return {
            'exploration': round(exploration, 3),
            'focused': round(focused, 3),
            'confused': round(confused, 3)
        }
    
    # =========================================================================
    # Time Series Analysis
    # =========================================================================
    
    def calculate_trend(self, samples: List[float]) -> Dict[str, float]:
        """Calculate linear trend in time series data"""
        if len(samples) < 2:
            return {'slope': 0.0, 'intercept': 0.0, 'r_squared': 0.0}
        
        n = len(samples)
        x = list(range(n))
        
        # Calculate means
        x_mean = sum(x) / n
        y_mean = sum(samples) / n
        
        # Calculate slope and intercept
        numerator = sum((x[i] - x_mean) * (samples[i] - y_mean) for i in range(n))
        denominator = sum((x[i] - x_mean) ** 2 for i in range(n))
        
        if denominator == 0:
            return {'slope': 0.0, 'intercept': y_mean, 'r_squared': 0.0}
        
        slope = numerator / denominator
        intercept = y_mean - slope * x_mean
        
        # Calculate R-squared
        y_pred = [slope * xi + intercept for xi in x]
        ss_res = sum((samples[i] - y_pred[i]) ** 2 for i in range(n))
        ss_tot = sum((samples[i] - y_mean) ** 2 for i in range(n))
        
        r_squared = 1 - (ss_res / ss_tot) if ss_tot > 0 else 0.0
        
        return {
            'slope': round(slope, 6),
            'intercept': round(intercept, 6),
            'r_squared': round(r_squared, 4)
        }
    
    def detect_anomalies(
        self, 
        samples: List[float], 
        threshold: float = 2.0
    ) -> List[Dict[str, any]]:
        """Detect anomalies using z-score method"""
        if len(samples) < 3:
            return []
        
        mean = statistics.mean(samples)
        std_dev = statistics.stdev(samples)
        
        if std_dev == 0:
            return []
        
        anomalies = []
        for i, value in enumerate(samples):
            z = abs(value - mean) / std_dev
            if z > threshold:
                anomalies.append({
                    'index': i,
                    'value': value,
                    'z_score': round(z, 3),
                    'direction': 'high' if value > mean else 'low'
                })
        
        return anomalies


# Factory function
def create_analyzer(significance_level: str = 'standard') -> StatisticalAnalyzer:
    """Create a StatisticalAnalyzer with specified significance level"""
    levels = {
        'very_high': SignificanceLevel.VERY_HIGH,
        'high': SignificanceLevel.HIGH,
        'standard': SignificanceLevel.STANDARD,
        'low': SignificanceLevel.LOW
    }
    return StatisticalAnalyzer(levels.get(significance_level, SignificanceLevel.STANDARD))


if __name__ == '__main__':
    # Example usage
    analyzer = create_analyzer('standard')
    
    # A/B test example
    control = [0, 1, 0, 0, 1, 0, 1, 1, 0, 0] * 100
    treatment = [0, 1, 1, 0, 1, 0, 1, 1, 1, 0] * 100
    
    result = analyzer.analyze_ab_test(control, treatment)
    print(f"A/B Test Result:")
    print(f"  Control conversion: {result.control_stats.mean:.3f}")
    print(f"  Treatment conversion: {result.treatment_stats.mean:.3f}")
    print(f"  P-value: {result.p_value:.4f}")
    print(f"  Significant: {result.is_significant}")
    print(f"  Uplift: {result.uplift:.2%}")
    
    # Biometric analysis example
    velocities = [100, 150, 200, 50, 80, 120, 90, 110]
    stillness = [500, 1200, 800, 2000, 300, 1500, 600]
    hesitation = [0.2, 0.5, 0.3, 0.8, 0.1, 0.6, 0.4]
    
    bio = analyzer.analyze_biometrics(velocities, stillness, hesitation)
    print(f"\nBiometric Analysis:")
    print(f"  Hesitation Score: {bio.hesitation_score:.3f}")
    print(f"  Engagement Score: {bio.engagement_score:.3f}")
    print(f"  Cognitive Load: {bio.cognitive_load_estimate:.3f}")
