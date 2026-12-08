# Battery monitor board: design notes (sample)

- Target: monitor 16 series cells, 2.5 V to 4.2 V each.
- Cell voltage accuracy goal: plus or minus 5 mV over 0 to 45 C.
- Sampling: every cell every 100 ms. Temperature every 1 s.
- Decision (rev B): move the balancing resistors off the measurement ground return to reduce measurement offset.
- Open question: is passive balancing at 60 mA enough for the planned 20 Ah cells?
- Owner for the thermal review: hardware lead.
