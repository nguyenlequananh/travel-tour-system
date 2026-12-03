package com.travelhub.service.impl;

import java.time.LocalDate;
import java.util.List;

import org.springframework.stereotype.Service;

import com.travelhub.service.TourDepartureService;

import lombok.RequiredArgsConstructor;
import com.travelhub.entity.TourGuide;
import com.travelhub.repository.TourGuideRepository;

import com.travelhub.dto.request.TourDepartureCreateRequest;
import com.travelhub.dto.request.TourDepartureUpdateRequest;
import com.travelhub.dto.response.TourDepartureResponse;
import com.travelhub.enums.DepartureStatus;
import com.travelhub.repository.TourDepartureRepository;
import org.springframework.transaction.annotation.Transactional;
import com.travelhub.entity.TourDeparture;
import com.travelhub.entity.Tour;
import com.travelhub.repository.TourRepository;

@RequiredArgsConstructor
@Service
public class TourDepartureServiceImpl implements TourDepartureService {
    public final TourDepartureRepository repository;
    public final TourRepository tourRepository;
        public final TourGuideRepository tourGuideRepository; 

    @Override
    @Transactional(readOnly = true)
    public List<TourDepartureResponse> getAllDepartures() {
        LocalDate today = LocalDate.now();
        return repository.findAllWithTourOrderByDepartureDateAsc()
                .stream()
                .sorted((a, b) -> {
                    boolean aPast = a.getDepartureDate().isBefore(today);
                    boolean bPast = b.getDepartureDate().isBefore(today);
                    if (aPast != bPast) return aPast ? 1 : -1; // Chuyến sắp đi lên trên
                    return aPast
                            ? b.getDepartureDate().compareTo(a.getDepartureDate()) // Đã qua: gần nhất lên trước
                            : a.getDepartureDate().compareTo(b.getDepartureDate()); // Sắp đi: gần nhất lên trước
                })
                .map(this::toResponseWithLeadGuide)
                .toList();
    }
     @Override
    @Transactional(readOnly = true)
    public List<TourDepartureResponse> getDeparturesByTourId(Long tourId) {
        return repository.findAllByTourId(tourId)
                .stream()
                .map(this::toResponseWithLeadGuide)
                .toList();
    }
    private TourDepartureResponse toResponseWithLeadGuide(TourDeparture departure) {
        TourGuide leadGuide = (tourGuideRepository != null)
                ? tourGuideRepository.findByDepartureIdAndIsLeadGuideTrue(departure.getId()).orElse(null)
                : null;
        return TourDepartureResponse.fromEntity(departure, leadGuide);
    }

    @Override
    @Transactional(readOnly = true)
    public TourDepartureResponse getDepartureById(Long id) {
        return TourDepartureResponse.fromEntity(findTourDepartureEntityById(id));
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public TourDepartureResponse createDeparture(TourDepartureCreateRequest request) {
        Tour tour = tourRepository.findById(request.getTourId())
                .orElseThrow(() -> new RuntimeException("Không tìm thấy tour với ID: " + request.getTourId()));
        if (request.getDepartureDate().isBefore(LocalDate.now())) {
            throw new RuntimeException("Ngày đầu không được trước ngày hiện tại");
        }
        

        LocalDate calculatedReturnDate = calculateReturnDate(request.getDepartureDate(), tour);
        TourDeparture tourDeparture = TourDeparture.builder()
                .tour(tour)
                .departureDate(request.getDepartureDate())
                .returnDate(calculatedReturnDate)
                .adultPrice(request.getAdultPrice())
                .childPrice(request.getChildPrice())
                .singleRoomSupplement(request.getSingleRoomSupplement())
                .maxSeats(request.getMaxSeats())
                .availableSeats(request.getMaxSeats())
                .status(DepartureStatus.OPEN)
                .build();
        return TourDepartureResponse.fromEntity(repository.save(tourDeparture));
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public TourDepartureResponse updateDeparture(Long id, TourDepartureUpdateRequest request) {
        TourDeparture tourDeparture = findTourDepartureEntityById(id);
        if (request.getDepartureDate().isBefore(LocalDate.now())) {
            throw new RuntimeException("Ngày đầu không được trước ngày hiện tại");
        }
        
        int bookedSeats = tourDeparture.getMaxSeats() - tourDeparture.getAvailableSeats();
        if (request.getMaxSeats() < bookedSeats) {
            throw new RuntimeException("Số chỗ để bán quá số chỗ đã được đặt trên đợt khởi hành");
        }

        LocalDate calculatedReturnDate = calculateReturnDate(request.getDepartureDate(), tourDeparture.getTour());
        tourDeparture.setDepartureDate(request.getDepartureDate());
        tourDeparture.setReturnDate(calculatedReturnDate);
        tourDeparture.setAdultPrice(request.getAdultPrice());
        tourDeparture.setChildPrice(request.getChildPrice());
        tourDeparture.setSingleRoomSupplement(request.getSingleRoomSupplement());
        tourDeparture.setMaxSeats(request.getMaxSeats());
        tourDeparture.setStatus(request.getStatus());
        tourDeparture.setAvailableSeats(request.getMaxSeats() - bookedSeats);
        return TourDepartureResponse.fromEntity(repository.save(tourDeparture));
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void changeDepartureStatus(Long id, DepartureStatus status) {
        TourDeparture tourDeparture = findTourDepartureEntityById(id);
        tourDeparture.setStatus(status);
        repository.save(tourDeparture);
    }

    public TourDeparture findTourDepartureEntityById(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy đợt khởi hành với ID: " + id));
    }

    private LocalDate calculateReturnDate(LocalDate departureDate, Tour tour) {
        int durationDays = (tour != null && tour.getDurationDays() != null && tour.getDurationDays() > 0)
                ? tour.getDurationDays()
                : 1;
        return departureDate.plusDays(durationDays - 1L);
    }
}
